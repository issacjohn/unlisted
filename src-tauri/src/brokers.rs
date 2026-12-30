use std::sync::LazyLock;

use regex::Regex;
use serde::{Deserialize, Serialize};

use crate::matcher::state_abbr;
use crate::vault::Profile;

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Broker {
    pub id: String,
    pub name: String,
    /// people-search | background-checks | marketing-data | portal
    pub category: String,
    /// Region buckets: US, UK, EU, CA, AU, GLOBAL
    pub regions: Vec<String>,
    #[serde(default)]
    pub us_states: Vec<String>,
    pub website: String,
    #[serde(default)]
    pub search_url: Option<String>,
    pub opt_out_url: String,
    /// form | email | form_or_email
    pub method: String,
    #[serde(default)]
    pub email: Option<String>,
    #[serde(default)]
    pub auto_scan: bool,
    #[serde(default)]
    pub adapter: Option<String>,
    pub avg_days: u32,
    pub follow_up_days: u32,
    /// easy | moderate | hard
    pub difficulty: String,
    #[serde(default)]
    pub requirements: Vec<String>,
    #[serde(default)]
    pub steps: Vec<String>,
    #[serde(default)]
    pub notes: String,
}

pub static REGISTRY: LazyLock<Vec<Broker>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../resources/brokers.json"))
        .expect("embedded brokers.json must be valid")
});

pub fn registry() -> &'static Vec<Broker> {
    &REGISTRY
}

pub fn get_broker(id: &str) -> Option<&'static Broker> {
    registry().iter().find(|b| b.id == id)
}

/// EU member states plus EEA countries that apply the GDPR.
pub const GDPR_COUNTRIES: &[&str] = &[
    "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT",
    "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "NO", "IS", "LI",
];

/// Map an ISO country code to the broker region bucket used in the registry.
pub fn region_for_country(country: &str) -> &'static str {
    let c = country.trim().to_uppercase();
    match c.as_str() {
        "US" => "US",
        "GB" => "UK",
        "CA" => "CA",
        "AU" | "NZ" => "AU",
        _ if GDPR_COUNTRIES.contains(&c.as_str()) => "EU",
        _ => "GLOBAL",
    }
}

/// Whether this broker is recommended for a person living in the given country.
pub fn recommended_for(broker: &Broker, country: &str, us_state: &str) -> bool {
    let c = country.trim().to_uppercase();
    if !broker.us_states.is_empty() {
        return c == "US"
            && broker
                .us_states
                .iter()
                .any(|s| s.eq_ignore_ascii_case(us_state.trim()));
    }
    let bucket = region_for_country(&c);
    if bucket == "GLOBAL" {
        broker.regions.iter().any(|r| r == "GLOBAL")
    } else {
        broker
            .regions
            .iter()
            .any(|r| r == bucket || r == "GLOBAL")
    }
}

pub fn recommended_count(profile: &Profile) -> usize {
    let country = profile.normalized_country();
    let state = profile.normalized_us_state();
    registry()
        .iter()
        .filter(|b| recommended_for(b, &country, &state))
        .count()
}

fn unresolved_message(token: &str, broker_name: &str) -> String {
    match token {
        "Phone" => "Add a phone number in Vault so this search link can be pre-filled.".to_string(),
        "Email" => "Add an email address in Vault so this search link can be pre-filled.".to_string(),
        "Zip" | "City" | "CityState" | "CityStateZip" | "CityStateHyphen" | "CityStateLowerHyphen"
        | "State" | "StateAbbr" | "StateAbbrLower" | "CityHyphen" | "CityLower" => format!(
            "Add your city, state and ZIP (or postcode) in Vault so {broker_name} searches can be pre-filled."
        ),
        _ => format!("Add your full name and address in Vault so {broker_name} searches can be pre-filled."),
    }
}

/// Fill a broker's search URL template with the profile's details.
pub fn build_search_url(broker: &Broker, profile: &Profile) -> Result<String, String> {
    let tpl = broker.search_url.as_deref().ok_or_else(|| {
        format!(
            "{} does not offer a direct search link. Open their website and search there.",
            broker.name
        )
    })?;
    let first = profile.first_name();
    let last = profile.last_name();
    if first.is_empty() || last.is_empty() {
        return Err("Add your full name in Vault first.".to_string());
    }
    let addr = profile.primary_address();
    let city = addr.map(|a| a.city.trim().to_string()).unwrap_or_default();
    let state = addr.map(|a| a.state.trim().to_string()).unwrap_or_default();
    let abbr = state_abbr(&state);
    let zip = addr.map(|a| a.zip.trim().to_string()).unwrap_or_default();

    let city_state = match (city.is_empty(), abbr.is_empty()) {
        (false, false) => format!("{city}, {abbr}"),
        (false, true) => city.clone(),
        (true, false) => abbr.clone(),
        (true, true) => String::new(),
    };
    let name = format!("{first} {last}");
    let name_hyphen = format!("{}-{}", first.replace(' ', "-"), last.replace(' ', "-"));
    let city_hyphen = city.replace(' ', "-");
    let phone = profile
        .phones
        .first()
        .map(|p| p.chars().filter(|c| c.is_ascii_digit() || *c == '+').collect::<String>())
        .unwrap_or_default();
    let email = profile.emails.first().cloned().unwrap_or_default();

    let pairs: Vec<(&str, String)> = vec![
        ("First", first.clone()),
        ("Last", last.clone()),
        ("Name", name.clone()),
        ("NameLower", name.to_lowercase()),
        ("NameHyphen", name_hyphen.clone()),
        ("NameHyphenLower", name_hyphen.to_lowercase()),
        ("City", city.clone()),
        ("CityLower", city.to_lowercase()),
        ("CityHyphen", city_hyphen.clone()),
        ("CityHyphenLower", city_hyphen.to_lowercase()),
        ("CityState", city_state.clone()),
        ("CityStateZip", format!("{city_state} {zip}").trim().to_string()),
        ("CityStateHyphen", format!("{city_hyphen}-{abbr}")),
        ("CityStateLowerHyphen", format!("{city_hyphen}-{abbr}").to_lowercase()),
        ("State", state.clone()),
        ("StateAbbr", abbr.clone()),
        ("StateAbbrLower", abbr.to_lowercase()),
        ("Zip", zip.clone()),
        ("Phone", phone.clone()),
        ("Email", email.clone()),
    ];

    // Refuse to build a half-empty search link: tell the user which detail is missing.
    let re = Regex::new(r"\{([A-Za-z]+)\}").expect("valid token regex");
    for caps in re.captures_iter(tpl) {
        let token = caps.get(1).map(|m| m.as_str()).unwrap_or("");
        let missing = match token {
            "City" | "CityLower" | "CityHyphen" | "CityHyphenLower" => city.is_empty(),
            "State" | "StateAbbr" | "StateAbbrLower" => abbr.is_empty(),
            "Zip" => zip.is_empty(),
            "CityState" | "CityStateHyphen" | "CityStateLowerHyphen" => {
                city.is_empty() || abbr.is_empty()
            }
            "CityStateZip" => city_state.trim().is_empty() && zip.is_empty(),
            "Phone" => phone.is_empty(),
            "Email" => email.is_empty(),
            _ => false,
        };
        if missing {
            return Err(unresolved_message(token, &broker.name));
        }
    }

    let mut out = tpl.to_string();
    for (key, value) in &pairs {
        out = out.replace(&format!("{{{key}}}"), &urlencoding::encode(value));
    }

    if let Some(caps) = re.captures(&out) {
        let token = caps.get(1).map(|m| m.as_str()).unwrap_or("");
        return Err(unresolved_message(token, &broker.name));
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    fn profile() -> Profile {
        Profile {
            full_name: "Alex Morgan".into(),
            addresses: vec![crate::vault::Address {
                street: "100 Congress Ave".into(),
                city: "Austin".into(),
                state: "Texas".into(),
                zip: "78701".into(),
            }],
            country: "US".into(),
            us_state: "TX".into(),
            ..Default::default()
        }
    }

    #[test]
    fn registry_is_valid_and_complete() {
        let reg = registry();
        assert!(reg.len() >= 30, "expected a broad registry, got {}", reg.len());
        let mut ids = HashSet::new();
        for b in reg {
            assert!(ids.insert(b.id.clone()), "duplicate id {}", b.id);
            assert!(!b.name.is_empty());
            assert!(b.website.starts_with("https://"), "{} website", b.id);
            assert!(b.opt_out_url.starts_with("https://"), "{} opt-out url", b.id);
            assert!(!b.steps.is_empty(), "{} needs steps", b.id);
            assert!(!b.requirements.is_empty(), "{} needs requirements", b.id);
            assert!(
                ["people-search", "background-checks", "marketing-data", "portal"]
                    .contains(&b.category.as_str()),
                "{} has unknown category {}",
                b.id,
                b.category
            );
            assert!(
                ["form", "email", "form_or_email"].contains(&b.method.as_str()),
                "{} has unknown method",
                b.id
            );
            assert!(!b.regions.is_empty(), "{} has no regions", b.id);
            if b.method != "form" {
                assert!(b.email.is_some(), "{} needs an email for method {}", b.id, b.method);
            }
        }
        for region in ["US", "UK", "EU", "CA", "AU", "GLOBAL"] {
            assert!(
                reg.iter().any(|b| b.regions.iter().any(|r| r == region)),
                "no brokers for region {region}"
            );
        }
    }

    #[test]
    fn auto_scan_brokers_have_adapters() {
        for b in registry().iter().filter(|b| b.auto_scan) {
            assert!(b.adapter.is_some(), "{} auto_scan without adapter", b.id);
            assert!(b.search_url.is_some(), "{} auto_scan without search url", b.id);
        }
    }

    #[test]
    fn builds_spokeo_search_url() {
        let b = get_broker("spokeo").unwrap();
        let url = build_search_url(b, &profile()).unwrap();
        assert_eq!(url, "https://www.spokeo.com/Alex-Morgan/TX/Austin");
    }

    #[test]
    fn builds_query_search_url_and_reports_missing_address() {
        let b = get_broker("truepeoplesearch").unwrap();
        let url = build_search_url(b, &profile()).unwrap();
        assert_eq!(
            url,
            "https://www.truepeoplesearch.com/results?name=Alex%20Morgan&citystatezip=Austin%2C%20TX%2078701"
        );

        let empty = Profile {
            full_name: "Alex Morgan".into(),
            ..Default::default()
        };
        let err = build_search_url(b, &empty).unwrap_err();
        assert!(err.contains("city, state and ZIP"), "{err}");
    }

    #[test]
    fn regions_are_recommended_by_country() {
        let us = profile();
        assert!(recommended_for(get_broker("spokeo").unwrap(), "US", "TX"));
        assert!(!recommended_for(get_broker("192-com").unwrap(), "US", "TX"));
        assert!(recommended_for(get_broker("california-drop").unwrap(), "US", "CA"));
        assert!(!recommended_for(get_broker("california-drop").unwrap(), "US", "TX"));
        assert!(!recommended_for(get_broker("california-drop").unwrap(), "CA", ""));
        assert!(recommended_for(get_broker("192-com").unwrap(), "GB", ""));
        assert!(recommended_for(get_broker("192-com").unwrap(), "GB", ""));

        // A German resident gets EU + global entries, not US people-search sites.
        assert!(recommended_for(get_broker("your-online-choices").unwrap(), "DE", ""));
        assert!(recommended_for(get_broker("google-results-about-you").unwrap(), "DE", ""));
        assert!(!recommended_for(get_broker("spokeo").unwrap(), "DE", ""));

        // Country with no specific brokers still gets global entries.
        assert!(recommended_for(get_broker("google-results-about-you").unwrap(), "JP", ""));
        assert!(!recommended_for(get_broker("zoominfo").unwrap(), "JP", "") == false);
        assert_eq!(recommended_count(&us) > 15, true);
    }

    #[test]
    fn search_url_none_explains_itself() {
        let b = get_broker("nuwber").unwrap();
        assert!(b.search_url.is_none());
        let err = build_search_url(b, &profile()).unwrap_err();
        assert!(err.contains("does not offer a direct search link"));
    }
}
