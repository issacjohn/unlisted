use serde::{Deserialize, Serialize};

use crate::vault::Profile;

#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CandidateAddress {
    pub street: String,
    pub city: String,
    pub state: String,
    pub zip: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Candidate {
    pub url: String,
    pub name: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    #[serde(default)]
    pub addresses: Vec<CandidateAddress>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MatchResult {
    pub url: String,
    pub name: String,
    pub score: u32,
    pub strong: bool,
    pub matched_fields: Vec<String>,
    pub addresses: Vec<CandidateAddress>,
    pub aliases: Vec<String>,
}

fn norm(s: &str) -> String {
    let mut out = String::new();
    let mut last_space = false;
    for ch in s.chars() {
        if ch.is_alphanumeric() {
            out.extend(ch.to_lowercase());
            last_space = false;
        } else if !out.is_empty() && !last_space {
            out.push(' ');
            last_space = true;
        }
    }
    out.trim().to_string()
}

fn tokens(s: &str) -> Vec<String> {
    norm(s).split_whitespace().map(|t| t.to_string()).collect()
}

fn compact(s: &str) -> String {
    s.chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(|c| c.to_lowercase())
        .collect()
}

/// Convert full state / province names (or abbreviations) to a canonical abbreviation.
pub fn state_abbr(state: &str) -> String {
    let raw = state.trim();
    if raw.is_empty() {
        return String::new();
    }
    let lower = raw.to_lowercase();
    let table: &[(&str, &str)] = &[
        // US states + DC + PR
        ("alabama", "AL"), ("alaska", "AK"), ("arizona", "AZ"), ("arkansas", "AR"),
        ("california", "CA"), ("colorado", "CO"), ("connecticut", "CT"), ("delaware", "DE"),
        ("district of columbia", "DC"), ("florida", "FL"), ("georgia", "GA"), ("hawaii", "HI"),
        ("idaho", "ID"), ("illinois", "IL"), ("indiana", "IN"), ("iowa", "IA"),
        ("kansas", "KS"), ("kentucky", "KY"), ("louisiana", "LA"), ("maine", "ME"),
        ("maryland", "MD"), ("massachusetts", "MA"), ("michigan", "MI"), ("minnesota", "MN"),
        ("mississippi", "MS"), ("missouri", "MO"), ("montana", "MT"), ("nebraska", "NE"),
        ("nevada", "NV"), ("new hampshire", "NH"), ("new jersey", "NJ"), ("new mexico", "NM"),
        ("new york", "NY"), ("north carolina", "NC"), ("north dakota", "ND"), ("ohio", "OH"),
        ("oklahoma", "OK"), ("oregon", "OR"), ("pennsylvania", "PA"), ("puerto rico", "PR"),
        ("rhode island", "RI"), ("south carolina", "SC"), ("south dakota", "SD"),
        ("tennessee", "TN"), ("texas", "TX"), ("utah", "UT"), ("vermont", "VT"),
        ("virginia", "VA"), ("washington", "WA"), ("west virginia", "WV"),
        ("wisconsin", "WI"), ("wyoming", "WY"),
        // Canadian provinces & territories
        ("alberta", "AB"), ("british columbia", "BC"), ("manitoba", "MB"),
        ("new brunswick", "NB"), ("newfoundland and labrador", "NL"), ("nova scotia", "NS"),
        ("ontario", "ON"), ("prince edward island", "PE"), ("quebec", "QC"),
        ("québec", "QC"), ("saskatchewan", "SK"), ("northwest territories", "NT"),
        ("nunavut", "NU"), ("yukon", "YT"),
        // Australian states & territories
        ("new south wales", "NSW"), ("victoria", "VIC"), ("queensland", "QLD"),
        ("western australia", "WA"), ("south australia", "SA"), ("tasmania", "TAS"),
        ("australian capital territory", "ACT"), ("northern territory", "NT"),
    ];
    for (name, abbr) in table {
        if lower == *name {
            return (*abbr).to_string();
        }
    }
    raw.to_uppercase()
}

fn state_matches(a: &str, b: &str) -> bool {
    let (a, b) = (state_abbr(a), state_abbr(b));
    !a.is_empty() && !b.is_empty() && (a == b || a.starts_with(&b) || b.starts_with(&a))
}

fn zip_matches(a: &str, b: &str) -> bool {
    let (a, b) = (compact(a), compact(b));
    if a.is_empty() || b.is_empty() {
        return false;
    }
    if a == b {
        return true;
    }
    // US ZIP+4 and partial postcodes: compare the shorter significant prefix.
    let min_len = a.len().min(b.len());
    min_len >= 5 && (a.starts_with(&b[..min_len]) || b.starts_with(&a[..min_len]))
}

fn street_matches(a: &str, b: &str) -> bool {
    let (na, nb) = (norm(a), norm(b));
    if na.is_empty() || nb.is_empty() {
        return false;
    }
    if na == nb {
        return true;
    }
    let ta = tokens(a);
    let tb = tokens(b);
    if ta.is_empty() || tb.is_empty() {
        return false;
    }
    // Leading house numbers must agree when both are numeric.
    let numeric = |s: &str| s.chars().all(|c| c.is_ascii_digit());
    if numeric(&ta[0]) && numeric(&tb[0]) && ta[0] != tb[0] {
        return false;
    }
    let shared = ta.iter().filter(|t| t.len() > 1 && tb.contains(t)).count();
    shared >= 2 || (ta.len() == 1 && tb.contains(&ta[0]))
}

fn name_matches(profile_name: &str, cand_tokens: &[String]) -> bool {
    let pt = tokens(profile_name);
    if pt.len() < 2 || cand_tokens.len() < 2 {
        return false;
    }
    let first = &pt[0];
    let last = &pt[pt.len() - 1];
    cand_tokens.iter().any(|t| t == first) && cand_tokens.iter().any(|t| t == last)
}

/// Score how strongly a candidate listing matches the profile.
/// Returns None when the name does not match at all.
pub fn score_candidate(profile: &Profile, cand: &Candidate) -> Option<MatchResult> {
    // All names the candidate is known by (primary + aliases).
    let mut cand_names: Vec<&str> = vec![cand.name.as_str()];
    cand_names.extend(cand.aliases.iter().map(|s| s.as_str()));
    let cand_tokens: Vec<Vec<String>> = cand_names.iter().map(|n| tokens(n)).collect();

    let mut matched_fields: Vec<String> = Vec::new();
    let mut name_matched = false;

    if let Some(cn) = cand_tokens.first() {
        if name_matches(&profile.full_name, cn) {
            name_matched = true;
            matched_fields.push("Full name".to_string());
        }
    }
    if !name_matched {
        // The listing may carry the profile's name as an alternate name (for example a
        // maiden name in Spokeo's additionalName field).
        if cand_tokens
            .iter()
            .skip(1)
            .any(|cn| name_matches(&profile.full_name, cn))
        {
            name_matched = true;
            matched_fields.push("Full name".to_string());
        }
    }
    if !name_matched {
        for alias in &profile.aliases {
            if cand_tokens.iter().any(|cn| name_matches(alias, cn)) {
                name_matched = true;
                matched_fields.push("Name alias".to_string());
                break;
            }
        }
    }
    if !name_matched {
        return None;
    }

    let mut score: u32 = 60; // first + last name
    let mut best_location_points: u32 = 0;
    let mut best_location_fields: Vec<String> = Vec::new();

    for pa in profile.addresses.iter().filter(|a| !a.is_empty()) {
        for ca in &cand.addresses {
            let mut pts: u32 = 0;
            let mut fields: Vec<String> = Vec::new();

            let zip_ok = zip_matches(&pa.zip, &ca.zip);
            let city_ok = !norm(&pa.city).is_empty() && norm(&pa.city) == norm(&ca.city);
            let state_ok = state_matches(&pa.state, &ca.state);
            let street_ok = street_matches(&pa.street, &ca.street);

            if zip_ok {
                pts += 20;
                fields.push(format!("ZIP {}", ca.zip.trim()));
            }
            if city_ok && state_ok {
                pts += 15;
                fields.push("City & state".to_string());
            } else if state_ok {
                pts += 5;
                fields.push("State".to_string());
            }
            if street_ok {
                pts += 15;
                fields.push("Street address".to_string());
            }

            if pts > best_location_points {
                best_location_points = pts;
                best_location_fields = fields;
            }
        }
    }

    score = (score + best_location_points).min(100);
    matched_fields.extend(best_location_fields);

    // A name alone is never enough to auto-flag: common names collide constantly.
    let strong = score >= 75 && !matched_fields.is_empty();

    Some(MatchResult {
        url: cand.url.clone(),
        name: cand.name.clone(),
        score,
        strong,
        matched_fields,
        addresses: cand.addresses.clone(),
        aliases: cand.aliases.clone(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::Address;

    fn profile() -> Profile {
        Profile {
            full_name: "Alex Morgan".into(),
            aliases: vec!["Alex J Morgan".into(), "Alex Carter".into()],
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

    fn addr(street: &str, city: &str, state: &str, zip: &str) -> CandidateAddress {
        CandidateAddress {
            street: street.into(),
            city: city.into(),
            state: state.into(),
            zip: zip.into(),
        }
    }

    #[test]
    fn strong_match_with_full_address() {
        let cand = Candidate {
            url: "https://example.com/profile/1".into(),
            name: "Alex J Morgan".into(),
            aliases: vec![],
            addresses: vec![addr("100 Congress Ave, Apt 4", "Austin", "TX", "78701")],
        };
        let m = score_candidate(&profile(), &cand).unwrap();
        assert_eq!(m.score, 100);
        assert!(m.strong);
        assert!(m.matched_fields.contains(&"Full name".to_string()));
        assert!(m.matched_fields.contains(&"ZIP 78701".to_string()));
        assert!(m.matched_fields.contains(&"Street address".to_string()));
    }

    #[test]
    fn name_only_is_not_strong() {
        let cand = Candidate {
            url: "https://example.com/profile/2".into(),
            name: "Alex Morgan".into(),
            aliases: vec![],
            addresses: vec![addr("5 Oak St", "Denver", "CO", "80202")],
        };
        let m = score_candidate(&profile(), &cand).unwrap();
        assert_eq!(m.score, 60);
        assert!(!m.strong);
    }

    #[test]
    fn different_last_name_does_not_match() {
        let cand = Candidate {
            url: "https://example.com/profile/3".into(),
            name: "Alex Smith".into(),
            aliases: vec![],
            addresses: vec![addr("100 Congress Ave", "Austin", "TX", "78701")],
        };
        assert!(score_candidate(&profile(), &cand).is_none());
    }

    #[test]
    fn alias_match_and_full_state_name() {
        let cand = Candidate {
            url: "https://example.com/profile/4".into(),
            name: "Alex Carter".into(),
            aliases: vec![],
            addresses: vec![addr("", "Austin", "Texas", "78701")],
        };
        let m = score_candidate(&profile(), &cand).unwrap();
        assert!(m.strong);
        assert!(m.matched_fields.contains(&"Name alias".to_string()));
        assert_eq!(m.score, 95);
    }

    #[test]
    fn street_numbers_must_agree() {
        let cand = Candidate {
            url: "https://example.com/profile/5".into(),
            name: "Alex Morgan".into(),
            aliases: vec![],
            addresses: vec![addr("200 Congress Ave", "Austin", "TX", "78701")],
        };
        let m = score_candidate(&profile(), &cand).unwrap();
        // ZIP + city/state still match, but the street number mismatch loses street points.
        assert_eq!(m.score, 95);
        assert!(!m.matched_fields.contains(&"Street address".to_string()));
    }

    #[test]
    fn profile_name_can_match_a_listing_alias() {
        // Primary name on the listing is abbreviated; the full name appears as an alternate.
        let cand = Candidate {
            url: "https://example.com/profile/6".into(),
            name: "A. Morgan".into(),
            aliases: vec!["Alex J Morgan".into()],
            addresses: vec![addr("100 Congress Ave", "Austin", "TX", "78701")],
        };
        let m = score_candidate(&profile(), &cand).unwrap();
        assert!(m.strong);
        assert!(m.matched_fields.contains(&"Full name".to_string()));
    }

    #[test]
    fn state_abbreviations_cover_multiple_countries() {
        assert_eq!(state_abbr("California"), "CA");
        assert_eq!(state_abbr("ca"), "CA");
        assert_eq!(state_abbr("Ontario"), "ON");
        assert_eq!(state_abbr("New South Wales"), "NSW");
        assert_eq!(state_abbr("Bavaria"), "BAVARIA");
    }
}
