use serde::{Deserialize, Serialize};

use crate::brokers::GDPR_COUNTRIES;
use crate::vault::Profile;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Jurisdiction {
    /// e.g. "US-CA", "GB", "DE", "BR"
    pub code: String,
    pub country_name: String,
    pub law: String,
    pub short_law: String,
    pub citation: String,
    pub deadline_days: u32,
    pub authority: String,
    pub authority_url: String,
    /// ccpa | gdpr | generic
    pub style: String,
    pub summary: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProfileField {
    pub label: String,
    pub value: String,
}

fn country_name(code: &str) -> String {
    let name = match code {
        "US" => "United States", "GB" => "United Kingdom", "CA" => "Canada", "AU" => "Australia",
        "NZ" => "New Zealand", "IE" => "Ireland", "AT" => "Austria", "BE" => "Belgium",
        "BG" => "Bulgaria", "HR" => "Croatia", "CY" => "Cyprus", "CZ" => "Czechia",
        "DK" => "Denmark", "EE" => "Estonia", "FI" => "Finland", "FR" => "France",
        "DE" => "Germany", "GR" => "Greece", "HU" => "Hungary", "IT" => "Italy",
        "LV" => "Latvia", "LT" => "Lithuania", "LU" => "Luxembourg", "MT" => "Malta",
        "NL" => "Netherlands", "PL" => "Poland", "PT" => "Portugal", "RO" => "Romania",
        "SK" => "Slovakia", "SI" => "Slovenia", "ES" => "Spain", "SE" => "Sweden",
        "NO" => "Norway", "IS" => "Iceland", "LI" => "Liechtenstein", "CH" => "Switzerland",
        "BR" => "Brazil", "MX" => "Mexico", "JP" => "Japan", "KR" => "South Korea",
        "IN" => "India", "SG" => "Singapore", "ZA" => "South Africa", "AR" => "Argentina",
        "CL" => "Chile", "CO" => "Colombia", "TR" => "Turkey", "AE" => "United Arab Emirates",
        "SA" => "Saudi Arabia", "IL" => "Israel", "CN" => "China", "HK" => "Hong Kong",
        "TW" => "Taiwan", "TH" => "Thailand", "ID" => "Indonesia", "PH" => "Philippines",
        "MY" => "Malaysia", "NG" => "Nigeria", "KE" => "Kenya", "MA" => "Morocco",
        "EG" => "Egypt", "VN" => "Vietnam", "UA" => "Ukraine", "RU" => "Russia",
        "PE" => "Peru", "UY" => "Uruguay", "CR" => "Costa Rica", "PA" => "Panama",
        "QA" => "Qatar", "KW" => "Kuwait", "JO" => "Jordan", "GH" => "Ghana",
        "LK" => "Sri Lanka", "BD" => "Bangladesh", "PK" => "Pakistan",
        _ => return code.to_string(),
    };
    name.to_string()
}

fn gdpr(code: &str, name: &str) -> Jurisdiction {
    Jurisdiction {
        code: code.to_string(),
        country_name: name.to_string(),
        law: "EU General Data Protection Regulation (GDPR) 2016/679".to_string(),
        short_law: "GDPR".to_string(),
        citation: "Article 17 (right to erasure) and Article 21 (right to object)".to_string(),
        deadline_days: 30,
        authority: "your national data protection authority (find yours via the EDPB)".to_string(),
        authority_url: "https://www.edpb.europa.eu/about-edpb/about-edpb/members_en".to_string(),
        style: "gdpr".to_string(),
        summary: "GDPR Article 17 gives you the right to erasure, and Article 21 lets you object to processing. Organisations must reply within one month.".to_string(),
    }
}

/// Pick the law and authority that apply to a person living in a given country.
pub fn jurisdiction(country: &str, us_state: &str) -> Jurisdiction {
    let c = country.trim().to_uppercase();
    let state = us_state.trim().to_uppercase();

    if c == "US" {
        if state == "CA" {
            return Jurisdiction {
                code: "US-CA".into(),
                country_name: "United States".into(),
                law: "California Consumer Privacy Act, as amended by the California Privacy Rights Act (CCPA/CPRA)".into(),
                short_law: "CCPA/CPRA".into(),
                citation: "Cal. Civ. Code § 1798.105 (right to delete) and § 1798.120 (right to opt out of sale/sharing)".into(),
                deadline_days: 45,
                authority: "California Privacy Protection Agency (CalPrivacy)".into(),
                authority_url: "https://cppa.ca.gov".into(),
                style: "ccpa".into(),
                summary: "CCPA/CPRA gives you the right to delete your data and stop its sale or sharing. Businesses must respond within 45 days.".into(),
            };
        }
        return Jurisdiction {
            code: "US".into(),
            country_name: "United States".into(),
            law: "applicable state consumer privacy law (for example the Virginia CDPA, Colorado CPA, Connecticut CTDPA or Texas TDPSA)".into(),
            short_law: "your state's privacy law".into(),
            citation: "your rights to delete, correct and opt out of the sale of personal data".into(),
            deadline_days: 45,
            authority: "your state Attorney General".into(),
            authority_url: "https://www.naag.org/find-my-ag/".into(),
            style: "generic".into(),
            summary: "Many US states give residents the right to delete their data and opt out of its sale. Businesses generally must respond within 45 days.".into(),
        };
    }

    if c == "GB" {
        return Jurisdiction {
            code: "GB".into(),
            country_name: "United Kingdom".into(),
            law: "UK GDPR and the Data Protection Act 2018".into(),
            short_law: "UK GDPR".into(),
            citation: "Article 17 (right to erasure) and Article 21 (right to object) of the UK GDPR".into(),
            deadline_days: 30,
            authority: "Information Commissioner's Office (ICO)".into(),
            authority_url: "https://ico.org.uk".into(),
            style: "gdpr".into(),
            summary: "The UK GDPR gives you the right to erasure and to object to processing. Organisations must reply within one month.".into(),
        };
    }

    if GDPR_COUNTRIES.contains(&c.as_str()) {
        return gdpr(&c, &country_name(&c));
    }

    let name = country_name(&c);
    let generic = |law: &str, short: &str, citation: &str, days: u32, authority: &str, url: &str, summary: &str| Jurisdiction {
        code: c.clone(),
        country_name: name.clone(),
        law: law.to_string(),
        short_law: short.to_string(),
        citation: citation.to_string(),
        deadline_days: days,
        authority: authority.to_string(),
        authority_url: url.to_string(),
        style: "generic".to_string(),
        summary: summary.to_string(),
    };

    match c.as_str() {
        "CH" => generic(
            "Swiss Federal Act on Data Protection (FADP)",
            "FADP",
            "Article 32 (right to erasure) and Article 30 (right to object)",
            30,
            "Federal Data Protection and Information Commissioner (FDPIC)",
            "https://www.edoeb.admin.ch",
            "Switzerland's FADP gives you the right to have personal data deleted and to object to processing.",
        ),
        "CA" => generic(
            "PIPEDA and applicable provincial privacy law (for example Quebec's Law 25)",
            "PIPEDA",
            "Principle 4.5 (limiting use, disclosure and retention) and your provincial privacy rights",
            30,
            "Office of the Privacy Commissioner of Canada (or your provincial commissioner)",
            "https://www.priv.gc.ca",
            "PIPEDA and provincial laws let you ask an organisation to stop using or delete your personal information.",
        ),
        "AU" => generic(
            "Australian Privacy Act 1988 (Cth)",
            "Privacy Act 1988",
            "Australian Privacy Principles 11.2 (destroy or de-identify) and 8 (correction)",
            30,
            "Office of the Australian Information Commissioner (OAIC)",
            "https://www.oaic.gov.au",
            "The Privacy Act requires organisations to destroy or de-identify personal information they no longer need, and to correct it on request.",
        ),
        "NZ" => generic(
            "New Zealand Privacy Act 2020",
            "Privacy Act 2020",
            "Information Privacy Principle 9 (retention limits) and IPP 7 (correction)",
            20,
            "Office of the Privacy Commissioner (New Zealand)",
            "https://www.privacy.org.nz",
            "New Zealand's Privacy Act limits how long personal information can be kept and gives you the right to correction.",
        ),
        "BR" => generic(
            "Brazil's Lei Geral de Proteção de Dados (LGPD, Law 13.709/2018)",
            "LGPD",
            "Article 18 (right to deletion of unnecessary or excessive data)",
            15,
            "National Data Protection Authority (ANPD)",
            "https://www.gov.br/anpd",
            "LGPD Article 18 gives you the right to have unnecessary or excessive data deleted and to object to processing.",
        ),
        "MX" => generic(
            "Mexico's Federal Law on Protection of Personal Data Held by Private Parties (LFPDPPP)",
            "LFPDPPP",
            "Articles 16 and 22 (ARCO rights, including cancellation)",
            20,
            "Mexico's data protection authority",
            "https://www.gob.mx",
            "Mexico's LFPDPPP gives you ARCO rights: access, rectification, cancellation and objection.",
        ),
        "JP" => generic(
            "Japan's Act on the Protection of Personal Information (APPI)",
            "APPI",
            "Article 27 (third-party provision) and Article 32 (retention limits)",
            30,
            "Personal Information Protection Commission (PPC)",
            "https://www.ppc.go.jp/en/",
            "Japan's APPI gives you rights over retained personal data, including disclosure, correction and cessation of use.",
        ),
        "KR" => generic(
            "Korea's Personal Information Protection Act (PIPA)",
            "PIPA",
            "Article 36 (destruction of personal information) and Article 37 (cessation of processing)",
            10,
            "Personal Information Protection Commission (PIPC)",
            "https://www.pipc.go.kr/eng/",
            "Korea's PIPA gives you the right to have personal information destroyed and to stop processing.",
        ),
        "IN" => generic(
            "India's Digital Personal Data Protection Act, 2023 (DPDP Act)",
            "DPDP Act",
            "Section 11 (right to erasure) and Section 8(7) (rights of the Data Principal)",
            30,
            "Data Protection Board of India",
            "",
            "India's DPDP Act gives Data Principals the right to erasure and correction of personal data.",
        ),
        "SG" => generic(
            "Singapore's Personal Data Protection Act 2012 (PDPA)",
            "PDPA",
            "Section 25 (retention limitation) and your rights of access and correction",
            30,
            "Personal Data Protection Commission (PDPC)",
            "https://www.pdpc.gov.sg",
            "Singapore's PDPA requires organisations to stop retaining personal data when it is no longer needed.",
        ),
        "ZA" => generic(
            "South Africa's Protection of Personal Information Act (POPIA)",
            "POPIA",
            "Sections 11 (consent/objection) and 24 (deletion of personal information)",
            30,
            "Information Regulator (South Africa)",
            "https://inforegulator.org.za",
            "POPIA gives you the right to object to processing and to have personal information deleted.",
        ),
        "AR" => generic(
            "Argentina's Personal Data Protection Act 25.326",
            "PDPA 25.326",
            "Articles 14 and 16 (rights to rectification and deletion)",
            10,
            "Agency for Access to Public Information (AAIP)",
            "https://www.argentina.gob.ar/aaip",
            "Argentina's data protection law gives you the right to request deletion of your personal data.",
        ),
        "CL" => generic(
            "Chile's Law 19.628 and data protection reform Law 21.719",
            "Chilean data protection law",
            "ARCO rights (access, rectification, cancellation and opposition)",
            20,
            "Chile's data protection authority",
            "",
            "Chilean law gives you ARCO rights, including cancellation (deletion) of your personal data.",
        ),
        "CO" => generic(
            "Colombia's Statutory Law 1581 of 2012 (habeas data)",
            "Law 1581 of 2012",
            "Articles 8 and 15 (right to suppression/deletion)",
            15,
            "Superintendence of Industry and Commerce (SIC)",
            "https://www.sic.gov.co",
            "Colombia's habeas data law gives you the right to know, update and request suppression of your data.",
        ),
        "TR" => generic(
            "Turkey's Personal Data Protection Law No. 6698 (KVKK)",
            "KVKK",
            "Article 11 (data subject rights, including deletion) and Article 7",
            30,
            "Personal Data Protection Authority (KVKK)",
            "https://www.kvkk.gov.tr",
            "Turkey's KVKK gives you the right to request deletion or destruction of your personal data.",
        ),
        "AE" => generic(
            "UAE Federal Decree-Law No. 45 of 2021 (Personal Data Protection Law)",
            "UAE PDPL",
            "Article 11 (right to erasure) and Article 12",
            30,
            "UAE Data Office",
            "https://www.uaedataoffice.ae",
            "The UAE PDPL gives you the right to request erasure of your personal data.",
        ),
        "SA" => generic(
            "Saudi Arabia's Personal Data Protection Law (PDPL)",
            "Saudi PDPL",
            "Article 18 (right to request destruction of personal data)",
            30,
            "Saudi Data & AI Authority (SDAIA)",
            "https://sdaia.gov.sa",
            "Saudi Arabia's PDPL gives you the right to request destruction of your personal data.",
        ),
        "IL" => generic(
            "Israel's Protection of Privacy Law, 5741-1981",
            "Protection of Privacy Law",
            "Section 14 (right to review and correct data) and the Privacy Protection Regulations",
            30,
            "Privacy Protection Authority",
            "https://www.gov.il/en/departments/the_privacy_protection_authority",
            "Israel's privacy law gives you the right to review data held about you and have it corrected or deleted.",
        ),
        "CN" => generic(
            "China's Personal Information Protection Law (PIPL)",
            "PIPL",
            "Article 47 (deletion of personal information)",
            15,
            "Cyberspace Administration of China (CAC)",
            "https://www.cac.gov.cn",
            "China's PIPL requires handlers to delete personal information once the purpose is fulfilled or consent is withdrawn.",
        ),
        "HK" => generic(
            "Hong Kong's Personal Data (Privacy) Ordinance (PDPO)",
            "PDPO",
            "Data Protection Principle 2 (accuracy and retention) and section 26 (erasure)",
            30,
            "Office of the Privacy Commissioner for Personal Data (PCPD)",
            "https://www.pcpd.org.hk",
            "Hong Kong's PDPO gives you the right to request correction and erasure of inaccurate or unnecessary data.",
        ),
        "TW" => generic(
            "Taiwan's Personal Data Protection Act",
            "PDPA",
            "Article 11 (limitation on retention) and Article 3 (data subject rights)",
            20,
            "Personal Data Protection Committee",
            "",
            "Taiwan's PDPA gives you the right to request deletion and cessation of collection or processing.",
        ),
        "TH" => generic(
            "Thailand's Personal Data Protection Act B.E. 2562 (PDPA)",
            "PDPA",
            "Section 33 (right to erasure) and Section 32 (right to object)",
            30,
            "Personal Data Protection Committee (PDPC)",
            "https://www.pdpc.or.th",
            "Thailand's PDPA gives you the right to erasure and to object to processing.",
        ),
        "ID" => generic(
            "Indonesia's Law No. 27 of 2022 on Personal Data Protection",
            "PDP Law",
            "Articles 43-44 (right to deletion and withdrawal of consent)",
            30,
            "Ministry of Communication and Informatics",
            "https://www.kominfo.go.id",
            "Indonesia's PDP Law gives you the right to request deletion of personal data and withdraw consent.",
        ),
        "PH" => generic(
            "Philippines' Data Privacy Act of 2012 (RA 10173)",
            "Data Privacy Act",
            "Section 16 (rights of the data subject, including erasure or blocking)",
            15,
            "National Privacy Commission (NPC)",
            "https://privacy.gov.ph",
            "The Philippines' Data Privacy Act gives you the right to erase or block personal data.",
        ),
        "MY" => generic(
            "Malaysia's Personal Data Protection Act 2010 (PDPA)",
            "PDPA",
            "Section 10 (notice and choice) and the data subject rights provisions",
            21,
            "Department of Personal Data Protection (JPDP)",
            "https://www.pdp.gov.my",
            "Malaysia's PDPA gives you rights to access and correct your personal data and to withdraw consent.",
        ),
        "NG" => generic(
            "Nigeria Data Protection Act 2023 (NDPA)",
            "NDPA",
            "Sections 2 and 34 (data subject rights, including deletion)",
            30,
            "Nigeria Data Protection Commission (NDPC)",
            "https://ndpc.gov.ng",
            "Nigeria's NDPA gives data subjects the right to request deletion and objection to processing.",
        ),
        "KE" => generic(
            "Kenya's Data Protection Act 2019",
            "Data Protection Act",
            "Sections 26 and 40 (right to erasure and objection)",
            30,
            "Office of the Data Protection Commissioner (ODPC)",
            "https://www.odpc.go.ke",
            "Kenya's Data Protection Act gives you the right to erasure and to object to processing.",
        ),
        "MA" => generic(
            "Morocco's Law 09-08 on the Protection of Individuals with regard to the Processing of Personal Data",
            "Law 09-08",
            "Articles 5 and 7 (right of access, rectification and deletion)",
            30,
            "National Commission for the Control of Personal Data Protection (CNDP)",
            "https://www.cndp.ma",
            "Morocco's Law 09-08 gives you the right to access, correct and delete your personal data.",
        ),
        "EG" => generic(
            "Egypt's Personal Data Protection Law No. 151 of 2020",
            "PDPL",
            "Articles 19-22 (data subject rights, including erasure)",
            15,
            "Egyptian Personal Data Protection Centre",
            "",
            "Egypt's PDPL gives data subjects rights to access, correct and erase their personal data.",
        ),
        "VN" => generic(
            "Vietnam's Decree 13/2023/ND-CP on Personal Data Protection",
            "PDP Decree 13",
            "Article 16 (right to deletion of personal data)",
            30,
            "Department of Cybersecurity (A05), Ministry of Public Security",
            "",
            "Vietnam's personal data protection rules give you the right to deletion and to withdraw consent.",
        ),
        "UA" => generic(
            "Ukraine's Law on Personal Data Protection (No. 2297-VI)",
            "Law 2297-VI",
            "Article 8 (rights of the data subject, including deletion) and Article 16",
            30,
            "Ukrainian Parliament Commissioner for Human Rights",
            "https://ombudsman.gov.ua",
            "Ukraine's data protection law gives you the right to access, correct and delete your personal data.",
        ),
        "RU" => generic(
            "Russia's Federal Law No. 152-FZ on Personal Data",
            "152-FZ",
            "Articles 14 and 21 (right to access, clarify, block or destroy personal data)",
            30,
            "Roskomnadzor",
            "https://rkn.gov.ru",
            "Russia's 152-FZ gives you the right to demand that your personal data be clarified, blocked or destroyed.",
        ),
        "PE" => generic(
            "Peru's Personal Data Protection Law (Law 29733)",
            "Law 29733",
            "Articles 18-20 (ARCO rights, including deletion)",
            15,
            "National Authority for the Protection of Personal Data (ANPD)",
            "https://www.gob.pe/ancpd",
            "Peru's data protection law gives you ARCO rights, including deletion of your data.",
        ),
        "UY" => generic(
            "Uruguay's Personal Data Protection Law No. 18.331",
            "Law 18.331",
            "Article 12 (right to deletion) and Article 11 (right to object)",
            10,
            "Unidad Reguladora y de Control de Datos Personales (URCDP)",
            "https://www.gub.uy/unidad-reguladora-control-datos-personales",
            "Uruguay's data protection law gives you the right to request deletion of your personal data.",
        ),
        "CR" => generic(
            "Costa Rica's Law No. 8968 on the Protection of the Person against the Processing of their Personal Data",
            "Law 8968",
            "Articles 6-7 (ARCO rights, including deletion)",
            15,
            "Agency for the Protection of Personal Data (PRODHAB)",
            "https://prodhab.go.cr",
            "Costa Rica's Law 8968 gives you ARCO rights over your personal data.",
        ),
        "PA" => generic(
            "Panama's Law 81 of 2019 on Personal Data Protection",
            "Law 81 of 2019",
            "Articles 20-23 (ARCO rights and deletion)",
            15,
            "National Authority for Transparency and Access to Information (ANTAI)",
            "https://www.antai.gob.pa",
            "Panama's data protection law gives you the right to request deletion of your personal data.",
        ),
        "QA" => generic(
            "Qatar's Law No. 13 of 2016 on Personal Data Privacy",
            "Law No. 13 of 2016",
            "Articles 7-10 (rights to access, correct and delete personal data)",
            30,
            "National Cyber Security Agency",
            "https://www.ncsa.gov.qa",
            "Qatar's data privacy law gives you the right to access, correct and delete your personal data.",
        ),
        "KW" => generic(
            "Kuwait's Data Protection Law No. 20 of 2014 (CITRA)",
            "Data Protection Law",
            "Articles 10-12 (rights to access, correct and erase personal data)",
            30,
            "Communication and Information Technology Regulatory Authority (CITRA)",
            "https://www.citra.gov.kw",
            "Kuwait's data protection rules give you rights over the processing of your personal data.",
        ),
        "JO" => generic(
            "Jordan's Personal Data Protection Law No. 24 of 2023",
            "PDPL",
            "Articles 14-17 (data subject rights, including deletion)",
            30,
            "Jordan's Personal Data Protection Council",
            "",
            "Jordan's PDPL gives data subjects rights to access, correct and erase their personal data.",
        ),
        "GH" => generic(
            "Ghana's Data Protection Act, 2012 (Act 843)",
            "Act 843",
            "Sections 33-35 (rights to access, correction and deletion)",
            30,
            "Data Protection Commission",
            "https://www.dataprotection.org.gh",
            "Ghana's Data Protection Act gives you the right to access and correct your data and to prevent unlawful processing.",
        ),
        "LK" => generic(
            "Sri Lanka's Personal Data Protection Act No. 9 of 2022",
            "PDPA",
            "Sections 8-9 (data subject rights, including erasure)",
            30,
            "Data Protection Authority of Sri Lanka",
            "",
            "Sri Lanka's PDPA gives data subjects the right to access, correct and erase personal data.",
        ),
        "BD" => generic(
            "Bangladesh's data protection framework and applicable privacy rules",
            "applicable data protection rules",
            "your right to request deletion and to object to processing",
            30,
            "Bangladesh's data protection authority",
            "",
            "Use this request together with the site's own opt-out. Bangladesh's comprehensive data protection law is still being implemented.",
        ),
        "PK" => generic(
            "Pakistan's draft Personal Data Protection Act and applicable privacy rules",
            "applicable privacy rules",
            "your right to request deletion and to object to processing",
            30,
            "Pakistan's data protection authority",
            "",
            "Use this request together with the site's own opt-out. Pakistan's comprehensive data protection law is still being implemented.",
        ),
        _ => generic(
            "applicable data protection and privacy laws",
            "applicable privacy law",
            "your right to request deletion of personal data and to object to its processing",
            30,
            "your local data protection authority",
            "",
            "Unlisted does not have a specific statute on file for this country, so this request cites the site's own opt-out plus your general right to deletion.",
        ),
    }
}

/// The details block that lets a broker find the requester's records.
pub fn profile_fields(profile: &Profile, listing_url: Option<&str>) -> Vec<ProfileField> {
    let mut fields = vec![ProfileField {
        label: "Full name".into(),
        value: profile.full_name.trim().to_string(),
    }];
    if !profile.aliases.is_empty() {
        fields.push(ProfileField {
            label: "Other names".into(),
            value: profile.aliases.join(", "),
        });
    }
    if !profile.date_of_birth.trim().is_empty() {
        fields.push(ProfileField {
            label: "Date of birth".into(),
            value: profile.date_of_birth.trim().to_string(),
        });
    }
    if !profile.emails.is_empty() {
        fields.push(ProfileField {
            label: "Email".into(),
            value: profile.emails.join(", "),
        });
    }
    if !profile.phones.is_empty() {
        fields.push(ProfileField {
            label: "Phone".into(),
            value: profile.phones.join(", "),
        });
    }
    let addresses = profile.formatted_addresses();
    if !addresses.is_empty() {
        fields.push(ProfileField {
            label: "Address".into(),
            value: addresses.join("\n"),
        });
    }
    if let Some(url) = listing_url.filter(|u| !u.trim().is_empty()) {
        fields.push(ProfileField {
            label: "Listing URL".into(),
            value: url.trim().to_string(),
        });
    }
    fields
}

fn details_block(fields: &[ProfileField]) -> String {
    fields
        .iter()
        .map(|f| {
            if f.value.contains('\n') {
                format!("{}:\n{}", f.label, f.value)
            } else {
                format!("{}: {}", f.label, f.value)
            }
        })
        .collect::<Vec<_>>()
        .join("\n")
}

pub fn build_deletion_email(
    profile: &Profile,
    broker_name: &str,
    j: &Jurisdiction,
    listing_url: Option<&str>,
) -> (String, String) {
    let fields = profile_fields(profile, listing_url);
    let details = details_block(&fields);
    let name = profile.full_name.trim();
    let subject = format!("Personal data deletion request - {name}");

    let body = match j.style.as_str() {
        "ccpa" => format!(
            "To the Privacy Team at {broker_name},\n\n\
I am a California resident exercising my rights under the California Consumer Privacy Act, as amended by the California Privacy Rights Act (CCPA/CPRA), Cal. Civ. Code § 1798.100 et seq.\n\n\
Please:\n\
1. Delete all personal information you hold about me (CCPA § 1798.105).\n\
2. Opt me out of the sale and sharing of my personal information (CCPA § 1798.120) and limit the use of my sensitive personal information.\n\
3. Direct your service providers and contractors to delete my personal information as well.\n\
4. Confirm in writing which categories of information you deleted and which you kept, and why.\n\n\
Details to help you locate my records:\n{details}\n\n\
You must respond within 45 days. Please do not sell or share my information while this request is pending. I do not need to create an account for this request to be honored.\n\n\
Sincerely,\n{name}\n"
        ),
        "gdpr" => format!(
            "To the Data Protection Officer at {broker_name},\n\n\
I live in {country} and I am exercising my right to erasure under Article 17(1) of the {short_law}, together with my right to object to processing for direct marketing under Article 21.\n\n\
Please:\n\
1. Erase all personal data you hold about me, including any profile, listing or marketing record.\n\
2. Stop processing, selling or sharing my personal data. Where you rely on consent, I withdraw it.\n\
3. Notify any third parties to whom you have disclosed my data that I have requested erasure, as required by Article 19.\n\
4. Confirm in writing when the erasure is complete.\n\n\
Details to help you identify me:\n{details}\n\n\
Under the {short_law} you must respond without undue delay and within one month (and may extend by two further months only if you tell me why). If you refuse, please explain your reasons and tell me how to complain to the {authority}. I understand I may also complain to a supervisory authority directly.\n\n\
Sincerely,\n{name}\n",
            country = j.country_name,
            short_law = j.short_law,
            authority = j.authority,
        ),
        _ => format!(
            "To the Privacy Team at {broker_name},\n\n\
I live in {country} and I am requesting the deletion of my personal information under {law}, specifically {citation}.\n\n\
Please:\n\
1. Delete all personal information you hold about me, including any profile, listing or marketing record.\n\
2. Stop selling, sharing or otherwise processing my personal information.\n\
3. Tell me whether you have shared my data with anyone else and, if so, ask them to delete it too.\n\
4. Confirm in writing when this is done.\n\n\
Details to help you identify me:\n{details}\n\n\
Please respond within {days} days. If you do not respond or refuse without a valid reason, I intend to complain to {authority}.\n\n\
Sincerely,\n{name}\n",
            country = j.country_name,
            law = j.law,
            citation = j.citation,
            days = j.deadline_days,
            authority = j.authority,
        ),
    };

    (subject, body)
}

pub fn build_escalation_email(
    profile: &Profile,
    broker_name: &str,
    j: &Jurisdiction,
    submitted_at: Option<&str>,
    reference: &str,
    listing_url: Option<&str>,
) -> (String, String) {
    let name = profile.full_name.trim();
    let date = submitted_at.unwrap_or("recently");
    let reference_line = if reference.trim().is_empty() {
        String::new()
    } else {
        format!("Confirmation reference: {}\n", reference.trim())
    };
    let details = details_block(&profile_fields(profile, listing_url));
    let subject = format!("Follow-up: overdue personal data deletion request - {name}");

    let law_line = match j.style.as_str() {
        "ccpa" => format!(
            "My request was made under the CCPA/CPRA (Cal. Civ. Code § 1798.105 and § 1798.120). The 45-day response period has passed."
        ),
        "gdpr" => format!(
            "My request was made under Article 17(1) and Article 21 of the {}. The one-month response period has passed.",
            j.short_law
        ),
        _ => format!(
            "My request was made under {} ({}). The {} day response period has passed.",
            j.law, j.citation, j.deadline_days
        ),
    };

    let body = format!(
        "To the Privacy Team at {broker_name},\n\n\
I am following up on my personal data deletion request, which I submitted on {date}.\n{reference_line}\n\
{law_line}\n\n\
I have not received a response. Please confirm within 7 days that:\n\
1. All personal information you hold about me has been deleted.\n\
2. My data is no longer sold, shared or otherwise processed.\n\
3. Any third parties who received my data have been told to delete it.\n\n\
Details to help you locate my records:\n{details}\n\n\
If I do not receive a satisfactory response, I will file a complaint with the {authority}{authority_note}.\n\n\
Sincerely,\n{name}\n",
        authority = j.authority,
        authority_note = if j.authority_url.is_empty() {
            String::new()
        } else {
            format!(" ({})", j.authority_url)
        },
    );

    (subject, body)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::Address;

    fn profile(country: &str, state: &str) -> Profile {
        Profile {
            full_name: "Alex Morgan".into(),
            aliases: vec!["Alex J Morgan".into()],
            date_of_birth: "1988-04-12".into(),
            emails: vec!["alex@example.com".into()],
            phones: vec!["+1 512 555 0100".into()],
            addresses: vec![Address {
                street: "100 Congress Ave".into(),
                city: "Austin".into(),
                state: "TX".into(),
                zip: "78701".into(),
            }],
            country: country.into(),
            us_state: state.into(),
            ..Default::default()
        }
    }

    #[test]
    fn california_uses_ccpa_template() {
        let j = jurisdiction("US", "CA");
        assert_eq!(j.style, "ccpa");
        assert_eq!(j.deadline_days, 45);
        assert!(j.law.contains("CCPA/CPRA"));
        let (subject, body) =
            build_deletion_email(&profile("US", "CA"), "Spokeo", &j, Some("https://spokeo.com/x"));
        assert!(subject.contains("Personal data deletion request"));
        assert!(body.contains("California Consumer Privacy Act"));
        assert!(body.contains("1798.105"));
        assert!(body.contains("Alex Morgan"));
        assert!(body.contains("Listing URL: https://spokeo.com/x"));
        assert!(body.contains("45 days"));
        // Must not cite another country's law.
        assert!(!body.contains("GDPR"));
    }

    #[test]
    fn other_us_states_get_generic_state_template() {
        let j = jurisdiction("US", "TX");
        assert_eq!(j.style, "generic");
        assert_eq!(j.deadline_days, 45);
        let (_, body) = build_deletion_email(&profile("US", "TX"), "Spokeo", &j, None);
        assert!(body.contains("state consumer privacy law"));
        // The request must not pretend to be a California/CCPA request.
        assert!(!body.contains("California Consumer Privacy Act"));
        assert!(!body.contains("1798.105"));
    }

    #[test]
    fn eu_countries_use_gdpr_template() {
        for (code, name) in [("DE", "Germany"), ("FR", "France"), ("ES", "Spain"), ("NO", "Norway")] {
            let j = jurisdiction(code, "");
            assert_eq!(j.style, "gdpr", "{code}");
            assert!(j.law.contains("GDPR"));
            assert_eq!(j.deadline_days, 30);
            assert_eq!(j.country_name, name);
            let (_, body) = build_deletion_email(&profile(code, ""), "Yasni", &j, None);
            assert!(body.contains("Article 17(1)"));
            assert!(body.contains(name));
            assert!(body.contains("one month"));
        }
    }

    #[test]
    fn uk_uses_uk_gdpr() {
        let j = jurisdiction("GB", "");
        assert_eq!(j.style, "gdpr");
        assert!(j.law.contains("UK GDPR"));
        assert!(j.authority.contains("ICO"));
        let (_, body) = build_deletion_email(&profile("GB", ""), "192.com", &j, Some("https://192.com/x"));
        assert!(body.contains("UK GDPR"));
        assert!(body.contains("United Kingdom"));
        assert!(body.contains("Information Commissioner"));
    }

    #[test]
    fn other_countries_have_specific_laws() {
        let cases = [
            ("CA", "PIPEDA"),
            ("AU", "Privacy Act 1988"),
            ("BR", "LGPD"),
            ("JP", "APPI"),
            ("KR", "PIPA"),
            ("IN", "DPDP Act"),
            ("SG", "PDPA"),
            ("ZA", "POPIA"),
            ("CH", "FADP"),
            ("TR", "KVKK"),
            ("AE", "Federal Decree-Law No. 45"),
            ("MX", "LFPDPPP"),
            ("PH", "Data Privacy Act"),
            ("NG", "NDPA"),
        ];
        for (code, needle) in cases {
            let j = jurisdiction(code, "");
            assert_eq!(j.code, code);
            assert!(j.style == "generic", "{code} should be generic");
            let haystack = format!("{} {}", j.law, j.short_law);
            assert!(haystack.contains(needle), "{code}: law '{}' / '{}' missing '{needle}'", j.law, j.short_law);
            let (_, body) = build_deletion_email(&profile(code, ""), "Broker", &j, None);
            assert!(body.contains(needle), "{code} body missing law");
            assert!(body.contains(j.country_name.as_str()), "{code} body missing country");
            assert!(!body.contains("GDPR"), "{code} must not cite GDPR");
            assert!(!body.contains("California"), "{code} must not cite California");
        }
    }

    #[test]
    fn unknown_country_falls_back_gracefully() {
        let j = jurisdiction("ZZ", "");
        assert_eq!(j.style, "generic");
        assert_eq!(j.code, "ZZ");
        assert_eq!(j.country_name, "ZZ");
        assert_eq!(j.deadline_days, 30);
        let (_, body) = build_deletion_email(&profile("ZZ", ""), "Broker", &j, None);
        assert!(body.contains("applicable data protection and privacy laws"));
        assert!(!body.contains("GDPR"));
    }

    #[test]
    fn escalation_mentions_authority_and_reference() {
        let j = jurisdiction("GB", "");
        let (subject, body) = build_escalation_email(
            &profile("GB", ""),
            "192.com",
            &j,
            Some("2026-12-01T10:00:00Z"),
            "REF-123",
            Some("https://192.com/listing"),
        );
        assert!(subject.contains("Follow-up"));
        assert!(body.contains("2026-12-01T10:00:00Z"));
        assert!(body.contains("REF-123"));
        assert!(body.contains("UK GDPR"));
        assert!(body.contains("Information Commissioner's Office"));
    }
}
