use regex::Regex;
use serde_json::Value;
use std::sync::LazyLock;
use std::time::Duration;

use crate::brokers::{build_search_url, Broker};
use crate::matcher::{score_candidate, Candidate, CandidateAddress, MatchResult};
use crate::vault::Profile;

pub const BROWSER_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

#[derive(Debug, Clone)]
pub enum ScanOutcome {
    Found(Vec<MatchResult>),
    Clear,
    Blocked(String),
    Error(String),
}

pub fn build_http_client() -> reqwest::Client {
    reqwest::Client::builder()
        .user_agent(BROWSER_UA)
        .timeout(Duration::from_secs(25))
        .connect_timeout(Duration::from_secs(10))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
        .expect("failed to build HTTP client")
}

static LD_SCRIPT_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"(?s)<script[^>]*data-testid="people-json-ld"[^>]*>(.*?)</script>"#)
        .expect("valid regex")
});

fn string_or_vec(value: Option<&Value>) -> Vec<String> {
    match value {
        Some(Value::String(s)) => vec![s.clone()],
        Some(Value::Array(items)) => items
            .iter()
            .filter_map(|v| v.as_str().map(|s| s.to_string()))
            .collect(),
        _ => Vec::new(),
    }
}

/// Parse Spokeo's structured `people-json-ld` block into candidates.
/// Kept separate from the HTTP call so it can be unit-tested with saved markup.
pub fn parse_spokeo_candidates(html: &str) -> Result<Vec<Candidate>, String> {
    let caps = LD_SCRIPT_RE
        .captures(html)
        .ok_or_else(|| "Spokeo returned a page without readable results.".to_string())?;
    let raw = caps.get(1).map(|m| m.as_str()).unwrap_or("").trim();
    let json: Value =
        serde_json::from_str(raw).map_err(|_| "Spokeo results could not be parsed.".to_string())?;
    let people: Vec<&Value> = match &json {
        Value::Array(items) => items.iter().collect(),
        Value::Object(_) => vec![&json],
        _ => Vec::new(),
    };

    let mut out = Vec::new();
    for person in people {
        let kind = person.get("@type").and_then(|v| v.as_str()).unwrap_or("");
        if kind != "Person" {
            continue;
        }
        let name = person
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let url = person
            .get("url")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if name.is_empty() || !url.starts_with("https://") {
            continue;
        }
        let aliases = string_or_vec(person.get("additionalName"));

        let mut addresses = Vec::new();
        let mut locations: Vec<&Value> = Vec::new();
        match person.get("homeLocation") {
            Some(Value::Array(items)) => locations.extend(items.iter()),
            Some(Value::Object(_)) => {
                if let Some(v) = person.get("homeLocation") {
                    locations.push(v);
                }
            }
            _ => {}
        }
        for loc in locations {
            if let Some(addr) = loc.get("address") {
                let get = |key: &str| {
                    addr.get(key)
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .trim()
                        .to_string()
                };
                addresses.push(CandidateAddress {
                    street: get("streetAddress"),
                    city: get("addressLocality"),
                    state: get("addressRegion"),
                    zip: get("postalCode"),
                });
            }
        }

        out.push(Candidate {
            url,
            name,
            aliases,
            addresses,
        });
    }
    Ok(out)
}

/// Parse a Spokeo results page and return name-matched profiles, sorted by score.
/// Callers decide whether a match is strong enough to report (see `MatchResult::strong`).
pub fn match_spokeo_html(profile: &Profile, html: &str) -> Result<Vec<MatchResult>, String> {
    let candidates = parse_spokeo_candidates(html)?;
    let mut matches: Vec<MatchResult> = candidates
        .iter()
        .filter_map(|c| score_candidate(profile, c))
        .collect();
    matches.sort_by(|a, b| b.score.cmp(&a.score));
    matches.dedup_by(|a, b| a.url == b.url);
    Ok(matches)
}

fn looks_blocked(body: &str) -> bool {
    let lower = body.to_lowercase();
    lower.contains("just a moment")
        || lower.contains("verify you are human")
        || lower.contains("attention required")
        || lower.contains("captcha-delivery")
        || lower.contains("access denied")
}

async fn scan_spokeo(client: &reqwest::Client, profile: &Profile) -> ScanOutcome {
    let Some(broker) = crate::brokers::get_broker("spokeo") else {
        return ScanOutcome::Error("Spokeo is missing from the registry.".to_string());
    };
    let url = match build_search_url(&broker, profile) {
        Ok(u) => u,
        Err(msg) => return ScanOutcome::Error(msg),
    };

    let resp = match client
        .get(&url)
        .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
        .header("Accept-Language", "en-US,en;q=0.9")
        .send()
        .await
    {
        Ok(r) => r,
        Err(e) => {
            let msg = if e.is_timeout() {
                "Spokeo took too long to respond.".to_string()
            } else {
                "Could not reach Spokeo. Check your internet connection.".to_string()
            };
            return ScanOutcome::Blocked(msg);
        }
    };

    let status = resp.status();
    if status.as_u16() == 403 || status.as_u16() == 429 || status.as_u16() == 503 {
        return ScanOutcome::Blocked(format!(
            "Spokeo blocked the automated check (HTTP {}). Use a guided browser check instead.",
            status.as_u16()
        ));
    }
    if !status.is_success() {
        return ScanOutcome::Error(format!("Spokeo returned HTTP {}.", status.as_u16()));
    }
    let body = match resp.text().await {
        Ok(b) => b,
        Err(_) => return ScanOutcome::Error("Could not read Spokeo's response.".to_string()),
    };

    if !body.contains("people-json-ld") {
        if looks_blocked(&body) {
            return ScanOutcome::Blocked(
                "Spokeo asked for human verification. Use a guided browser check instead.".to_string(),
            );
        }
        // No results block: assume clear if the page looks like a normal empty results page.
        if body.to_lowercase().contains("no results") {
            return ScanOutcome::Clear;
        }
        return ScanOutcome::Error(
            "Spokeo's page layout changed and could not be read. Use a guided browser check."
                .to_string(),
        );
    }

    match match_spokeo_html(profile, &body) {
        Ok(matches) if matches.is_empty() => ScanOutcome::Clear,
        Ok(matches) => ScanOutcome::Found(matches),
        Err(e) => ScanOutcome::Error(e),
    }
}

/// Run the best available automated scan for a broker.
/// Only Spokeo currently permits non-browser scanning; all other brokers are guided.
pub async fn scan_broker(client: &reqwest::Client, broker: &Broker, profile: &Profile) -> ScanOutcome {
    if !broker.auto_scan {
        return ScanOutcome::Blocked(format!(
            "{} does not allow automated checks. Use a guided browser check.",
            broker.name
        ));
    }
    match broker.adapter.as_deref() {
        Some("spokeo") => scan_spokeo(client, profile).await,
        _ => ScanOutcome::Blocked(format!(
            "{} blocks automated checks. Use a guided browser check.",
            broker.name
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::Address;

    const SAMPLE_JSON_LD: &str = r#"
    <html><head><title>Test</title></head><body>
    <script data-testid="people-json-ld" type="application/ld+json">
    [
      {"@context":"http://schema.org","@type":"Person","additionalName":["Alex J Morgan"],
       "homeLocation":[{"@type":"Place","address":{"@type":"PostalAddress","addressLocality":"Austin","addressRegion":"TX","postalCode":"78701","streetAddress":"100 Congress Ave"}}],
       "name":"Alex Morgan","url":"https://www.spokeo.com/Alex-Morgan/TX/Austin/p111"},
      {"@context":"http://schema.org","@type":"Person",
       "homeLocation":[{"@type":"Place","address":{"@type":"PostalAddress","addressLocality":"Dallas","addressRegion":"TX","postalCode":"75201","streetAddress":"5 Elm St"}}],
       "name":"Alex Morgan","url":"https://www.spokeo.com/Alex-Morgan/TX/Dallas/p222"},
      {"@context":"http://schema.org","@type":"Person",
       "homeLocation":[{"@type":"Place","address":{"@type":"PostalAddress","addressLocality":"Austin","addressRegion":"TX","postalCode":"78701","streetAddress":"100 Congress Ave"}}],
       "name":"Jordan Taylor","url":"https://www.spokeo.com/Jordan-Taylor/TX/Austin/p333"}
    ]
    </script></body></html>"#;

    fn profile() -> Profile {
        Profile {
            full_name: "Alex Morgan".into(),
            aliases: vec![],
            addresses: vec![Address {
                street: "100 Congress Ave".into(),
                city: "Austin".into(),
                state: "TX".into(),
                zip: "78701".into(),
            }],
            country: "US".into(),
            us_state: "TX".into(),
            ..Default::default()
        }
    }

    #[test]
    fn parses_spokeo_json_ld_and_filters_weak_matches() {
        let candidates = parse_spokeo_candidates(SAMPLE_JSON_LD).unwrap();
        assert_eq!(candidates.len(), 3);
        assert_eq!(candidates[0].aliases, vec!["Alex J Morgan".to_string()]);
        assert_eq!(candidates[0].addresses[0].zip, "78701");

        let matches = match_spokeo_html(&profile(), SAMPLE_JSON_LD).unwrap();
        // Both name matches are returned, strongest first; only the Austin one is strong.
        assert_eq!(matches.len(), 2);
        assert_eq!(matches[0].url, "https://www.spokeo.com/Alex-Morgan/TX/Austin/p111");
        assert!(matches[0].score >= 95 && matches[0].strong);
        assert_eq!(matches[1].url, "https://www.spokeo.com/Alex-Morgan/TX/Dallas/p222");
        assert!(!matches[1].strong);
    }

    #[test]
    fn different_name_is_not_returned() {
        // Replace every mention (primary name and aliases) so this is a different person.
        let html = SAMPLE_JSON_LD.replace("Alex", "Sam");
        let matches = match_spokeo_html(&profile(), &html).unwrap();
        assert!(matches.is_empty());
    }

    #[test]
    fn alias_on_the_listing_can_match_the_profile() {
        // Spokeo's additionalName often holds maiden or alternate names for the same person.
        let html = SAMPLE_JSON_LD.replace("\"name\":\"Alex Morgan\"", "\"name\":\"A. Morgan\"");
        let matches = match_spokeo_html(&profile(), &html).unwrap();
        assert!(!matches.is_empty());
    }

    #[test]
    fn missing_json_ld_is_an_error() {
        let err = parse_spokeo_candidates("<html><body>Nothing here</body></html>").unwrap_err();
        assert!(err.contains("without readable results"));
    }

    #[test]
    fn blocked_page_detection() {
        assert!(looks_blocked("<title>Just a moment...</title>"));
        assert!(looks_blocked("<p>Please verify you are human</p>"));
        assert!(!looks_blocked("<html>results</html>"));
    }
}
