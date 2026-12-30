use std::collections::HashMap;
use std::sync::LazyLock;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::matcher::state_abbr;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PostcodeLookup {
    pub city: String,
    /// Full state / province / region name where known (e.g. "California").
    pub state: String,
    /// Short code where known (e.g. "CA", "ON", "NSW").
    pub state_abbr: String,
    pub country: String,
    /// "offline" (bundled dataset) or "online" (zippopotam.us fallback)
    pub source: String,
}

struct OfflineData {
    /// ZIP (5 digits) -> (city, state abbreviation)
    us: HashMap<String, (String, String)>,
    /// FSA (3 chars) -> (area name, province name, province abbreviation if recognised)
    ca: HashMap<String, (String, String, Option<String>)>,
}

static OFFLINE: LazyLock<OfflineData> = LazyLock::new(|| {
    #[derive(Deserialize)]
    struct Raw {
        #[serde(rename = "US")]
        us: Vec<(String, String, String)>,
        #[serde(rename = "CA")]
        ca: Vec<(String, String, String)>,
    }
    let raw: Raw = serde_json::from_str(include_str!("../resources/postcodes.json"))
        .expect("embedded postcodes.json must be valid");
    let us = raw
        .us
        .into_iter()
        .map(|(zip, city, abbr)| (zip, (city, abbr)))
        .collect();
    let ca = raw
        .ca
        .into_iter()
        .map(|(fsa, city, province)| {
            let abbr = ca_province_abbr(&province).map(|s| s.to_string());
            (fsa, (city, province, abbr))
        })
        .collect();
    OfflineData { us, ca }
});

pub fn us_state_name(abbr: &str) -> &'static str {
    match abbr.trim().to_uppercase().as_str() {
        "AL" => "Alabama", "AK" => "Alaska", "AZ" => "Arizona", "AR" => "Arkansas",
        "CA" => "California", "CO" => "Colorado", "CT" => "Connecticut", "DE" => "Delaware",
        "DC" => "District of Columbia", "FL" => "Florida", "GA" => "Georgia", "HI" => "Hawaii",
        "ID" => "Idaho", "IL" => "Illinois", "IN" => "Indiana", "IA" => "Iowa",
        "KS" => "Kansas", "KY" => "Kentucky", "LA" => "Louisiana", "ME" => "Maine",
        "MD" => "Maryland", "MA" => "Massachusetts", "MI" => "Michigan", "MN" => "Minnesota",
        "MS" => "Mississippi", "MO" => "Missouri", "MT" => "Montana", "NE" => "Nebraska",
        "NV" => "Nevada", "NH" => "New Hampshire", "NJ" => "New Jersey", "NM" => "New Mexico",
        "NY" => "New York", "NC" => "North Carolina", "ND" => "North Dakota", "OH" => "Ohio",
        "OK" => "Oklahoma", "OR" => "Oregon", "PA" => "Pennsylvania", "PR" => "Puerto Rico",
        "RI" => "Rhode Island", "SC" => "South Carolina", "SD" => "South Dakota",
        "TN" => "Tennessee", "TX" => "Texas", "UT" => "Utah", "VT" => "Vermont",
        "VA" => "Virginia", "WA" => "Washington", "WV" => "West Virginia", "WI" => "Wisconsin",
        "WY" => "Wyoming", "VI" => "U.S. Virgin Islands", "GU" => "Guam",
        "AS" => "American Samoa", "MP" => "Northern Mariana Islands",
        _ => "",
    }
}

fn ca_province_abbr(province: &str) -> Option<&'static str> {
    match province.trim().to_lowercase().as_str() {
        "alberta" => Some("AB"),
        "british columbia" => Some("BC"),
        "manitoba" => Some("MB"),
        "new brunswick" => Some("NB"),
        "newfoundland and labrador" => Some("NL"),
        "nova scotia" => Some("NS"),
        "ontario" => Some("ON"),
        "prince edward island" => Some("PE"),
        "quebec" | "québec" => Some("QC"),
        "saskatchewan" => Some("SK"),
        "northwest territory" | "northwest territories" => Some("NT"),
        "nunavut" | "nunavut territory" => Some("NU"),
        "yukon" | "yukon territory" => Some("YT"),
        _ => None,
    }
}

/// Drop trailing area descriptions in parentheses, e.g. "Downtown Toronto (CN Tower...)".
pub fn clean_place_name(raw: &str) -> String {
    let cut = match raw.find(" (") {
        Some(idx) => &raw[..idx],
        None => raw,
    };
    cut.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn validate(country: &str, postcode: &str) -> Result<(String, String), String> {
    let c = country.trim().to_uppercase();
    if c.len() != 2 || !c.chars().all(|ch| ch.is_ascii_alphabetic()) {
        return Err("Choose a country first.".to_string());
    }
    let pc = postcode.trim().to_string();
    if pc.is_empty() {
        return Err("Enter a postcode first.".to_string());
    }
    if pc.len() > 16 {
        return Err("That postcode is too long.".to_string());
    }
    if !pc
        .chars()
        .all(|ch| ch.is_ascii_alphanumeric() || ch == ' ' || ch == '-')
    {
        return Err("Enter a valid postcode.".to_string());
    }
    Ok((c, pc))
}

/// Look up US ZIP codes and Canadian FSAs from the bundled offline dataset.
pub fn lookup_offline(country: &str, postcode: &str) -> Option<PostcodeLookup> {
    let c = country.trim().to_uppercase();
    let pc = postcode.trim().to_uppercase();

    if c == "US" {
        let digits: String = pc.chars().filter(|ch| ch.is_ascii_digit()).collect();
        if digits.len() < 5 {
            return None;
        }
        let (city, abbr) = OFFLINE.us.get(&digits[..5])?;
        return Some(PostcodeLookup {
            city: city.clone(),
            state: us_state_name(abbr).to_string(),
            state_abbr: abbr.clone(),
            country: "US".to_string(),
            source: "offline".to_string(),
        });
    }

    if c == "CA" {
        let fsa: String = pc.chars().filter(|ch| ch.is_ascii_alphanumeric()).collect();
        if fsa.len() < 3 {
            return None;
        }
        let key = &fsa[..3];
        let (city, province, abbr) = OFFLINE.ca.get(key)?;
        let abbr = abbr.as_ref()?; // messy upstream entries fall through to the online lookup
        return Some(PostcodeLookup {
            city: city.clone(),
            state: province.clone(),
            state_abbr: abbr.clone(),
            country: "CA".to_string(),
            source: "offline".to_string(),
        });
    }
    None
}

/// Build the identifiers the zippopotam.us API accepts for a postcode.
fn online_candidates(country: &str, postcode: &str) -> Vec<String> {
    let pc = postcode.trim().to_uppercase();
    let compact: String = pc.chars().filter(|ch| !ch.is_whitespace()).collect();
    match country {
        // UK postcodes are only indexed by outward code (e.g. "SW1A" from "SW1A 1AA").
        "GB" => {
            let outward = if let Some((first, _)) = pc.split_once(' ') {
                first.to_string()
            } else if compact.len() > 3 {
                compact[..compact.len() - 3].to_string()
            } else {
                compact
            };
            vec![outward]
        }
        // Canadian postal codes are indexed by FSA (first three characters).
        "CA" => {
            if compact.len() >= 3 {
                vec![compact[..3].to_string()]
            } else {
                vec![compact]
            }
        }
        // Dutch postcodes are indexed by the four digits.
        "NL" => {
            let digits: String = compact
                .chars()
                .take_while(|ch| ch.is_ascii_digit())
                .take(4)
                .collect();
            if digits.len() == 4 {
                vec![digits]
            } else {
                vec![compact]
            }
        }
        _ => vec![compact],
    }
}

/// Resolve a postcode to a city and state/region.
/// US and Canadian postcodes use the bundled offline dataset; everything else uses
/// zippopotam.us, with manual entry as the graceful fallback.
pub async fn lookup_postcode(
    client: &reqwest::Client,
    country: &str,
    postcode: &str,
) -> Result<PostcodeLookup, String> {
    let (country, pc) = validate(country, postcode)?;

    if let Some(hit) = lookup_offline(&country, &pc) {
        return Ok(hit);
    }

    let candidates = online_candidates(&country, &pc);
    for candidate in candidates {
        if candidate.is_empty() {
            continue;
        }
        let url = format!(
            "https://api.zippopotam.us/{}/{}",
            country.to_lowercase(),
            urlencoding::encode(&candidate)
        );
        let resp = match client
            .get(&url)
            .header("Accept", "application/json")
            .header("User-Agent", "Unlisted/0.1 (postcode auto-fill)")
            .send()
            .await
        {
            Ok(r) => r,
            Err(_) => {
                return Err(
                    "Postcode lookup is unavailable right now. Enter your city and state manually."
                        .to_string(),
                )
            }
        };
        let status = resp.status();
        if status.as_u16() == 404 {
            continue;
        }
        if !status.is_success() {
            return Err(
                "Postcode lookup is unavailable right now. Enter your city and state manually."
                    .to_string(),
            );
        }
        let json: Value = match resp.json().await {
            Ok(v) => v,
            Err(_) => return Err("Postcode lookup returned an unexpected response.".to_string()),
        };
        let Some(place) = json
            .get("places")
            .and_then(|v| v.as_array())
            .and_then(|a| a.first())
        else {
            continue;
        };
        let get = |key: &str| {
            place
                .get(key)
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string()
        };
        let city = clean_place_name(&get("place name"));
        let mut state = get("state");
        let mut abbr = get("state abbreviation").to_uppercase();

        if country == "US" {
            if abbr.is_empty() {
                abbr = state_abbr(&state);
            }
            if state.is_empty() {
                state = us_state_name(&abbr).to_string();
            }
        } else if abbr.is_empty() && !state.is_empty() {
            abbr = if country == "CA" {
                ca_province_abbr(&state).unwrap_or("").to_string()
            } else {
                state_abbr(&state)
            };
        }

        if city.is_empty() && state.is_empty() {
            continue;
        }
        let city = if city.is_empty() { state.clone() } else { city };
        return Ok(PostcodeLookup {
            city,
            state,
            state_abbr: abbr,
            country,
            source: "online".to_string(),
        });
    }

    Err("No match found for that postcode. Check it, or enter your city and state manually."
        .to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offline_dataset_is_complete() {
        assert!(OFFLINE.us.len() > 40_000, "expected a full US ZIP dataset");
        assert!(OFFLINE.ca.len() > 1_000, "expected Canadian FSAs");
        assert_eq!(us_state_name("CA"), "California");
        assert_eq!(us_state_name("tx"), "Texas");
        assert_eq!(us_state_name("ZZ"), "");
    }

    #[test]
    fn offline_us_lookups() {
        let ca = lookup_offline("US", "90210").unwrap();
        assert_eq!(ca.city, "Beverly Hills");
        assert_eq!(ca.state, "California");
        assert_eq!(ca.state_abbr, "CA");
        assert_eq!(ca.source, "offline");

        let oakland = lookup_offline("us", "94606").unwrap();
        assert_eq!(oakland.city, "Oakland");
        assert_eq!(oakland.state_abbr, "CA");

        let ny = lookup_offline("US", "10001").unwrap();
        assert_eq!(ny.city, "New York");
        assert_eq!(ny.state, "New York");
        assert_eq!(ny.state_abbr, "NY");

        // ZIP+4 and lowercase input still resolve.
        let plus4 = lookup_offline("US", "78701-1234").unwrap();
        assert_eq!(plus4.city, "Austin");
        assert_eq!(plus4.state, "Texas");
        assert_eq!(plus4.state_abbr, "TX");
    }

    #[test]
    fn offline_canada_lookups() {
        let toronto = lookup_offline("CA", "M5V 3L9").unwrap();
        assert_eq!(toronto.state, "Ontario");
        assert_eq!(toronto.state_abbr, "ON");
        assert_eq!(toronto.city, "Downtown Toronto");
        assert_eq!(toronto.source, "offline");

        let ottawa = lookup_offline("CA", "K1A 0B1").unwrap();
        assert_eq!(ottawa.state, "Ontario");
        assert_eq!(ottawa.state_abbr, "ON");

        // FSAs whose upstream region field is a town/county rather than a province fall
        // through to the online lookup instead of storing bad region data.
        assert!(lookup_offline("CA", "E1H 1A1").is_none());
        assert!(lookup_offline("CA", "E2E 1A1").is_none());
    }

    #[test]
    fn offline_unknown_and_short_postcodes_return_none() {
        assert!(lookup_offline("US", "00000").is_none());
        assert!(lookup_offline("US", "9460").is_none());
        assert!(lookup_offline("US", "ABCDE").is_none());
        assert!(lookup_offline("US", "94606").is_some());
        assert!(lookup_offline("CA", "Z9Z").is_none());
        assert!(lookup_offline("GB", "SW1A 1AA").is_none());
        assert!(lookup_offline("DE", "10115").is_none());
    }

    #[test]
    fn online_candidates_follow_country_rules() {
        assert_eq!(online_candidates("GB", "SW1A 1AA"), vec!["SW1A"]);
        assert_eq!(online_candidates("GB", "m1 1ae"), vec!["M1"]);
        assert_eq!(online_candidates("CA", "K1A 0B1"), vec!["K1A"]);
        assert_eq!(online_candidates("NL", "1012 JS"), vec!["1012"]);
        assert_eq!(online_candidates("DE", "10115"), vec!["10115"]);
        assert_eq!(online_candidates("AU", "2000"), vec!["2000"]);
        assert_eq!(online_candidates("IN", "110001"), vec!["110001"]);
    }

    #[test]
    fn validation_rejects_bad_input() {
        assert!(validate("USA", "90210").unwrap_err().contains("country"));
        assert!(validate("", "90210").unwrap_err().contains("country"));
        assert!(validate("US", "   ").unwrap_err().contains("postcode"));
        assert!(validate("US", "90210<script>").unwrap_err().contains("valid postcode"));
        assert!(validate("US", &"1".repeat(20)).unwrap_err().contains("too long"));
        assert_eq!(validate("us", " 90210 ").unwrap(), ("US".to_string(), "90210".to_string()));
    }

    #[test]
    fn place_names_are_cleaned() {
        assert_eq!(
            clean_place_name("Downtown Toronto (CN Tower / King and Spadina)"),
            "Downtown Toronto"
        );
        assert_eq!(clean_place_name("  Beverly   Hills "), "Beverly Hills");
        assert_eq!(clean_place_name("Berlin"), "Berlin");
    }
}
