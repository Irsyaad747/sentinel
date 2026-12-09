use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;

pub struct GeneratedSourceToken {
    pub token_id: String,
    pub plaintext: String,
    pub token_hash: String,
}

pub struct ParsedSourceToken {
    token_id: String,
    secret: [u8; 32],
}

impl ParsedSourceToken {
    pub fn token_id(&self) -> &str {
        &self.token_id
    }

    pub fn verify_hash(&self, stored_hash: &str) -> bool {
        let Ok(decoded_hash) = hex::decode(stored_hash) else {
            return false;
        };

        let Ok(expected_hash): Result<[u8; 32], _> = decoded_hash.try_into() else {
            return false;
        };

        let actual_hash: [u8; 32] = Sha256::digest(self.secret).into();

        actual_hash.ct_eq(&expected_hash).unwrap_u8() == 1
    }
}

pub fn generate_source_token() -> Result<GeneratedSourceToken, std::io::Error> {
    let mut identifier_bytes = [0u8; 12];
    let mut secret_bytes = [0u8; 32];

    getrandom::fill(&mut identifier_bytes)
        .map_err(|_| std::io::Error::other("Unable to generate secure token identifier"))?;

    getrandom::fill(&mut secret_bytes).map_err(|_| std::io::Error::other("Unable to generate secure token secret"))?;

    let token_id = hex::encode(identifier_bytes);
    let secret = hex::encode(secret_bytes);

    let token_hash = hex::encode(Sha256::digest(secret_bytes));

    let plaintext = format!("snt_{token_id}_{secret}");

    Ok(GeneratedSourceToken {
        token_id,
        plaintext,
        token_hash,
    })
}

pub fn parse_source_token(plaintext: &str) -> Option<ParsedSourceToken> {
    let mut parts = plaintext.split('_');

    if parts.next()? != "snt" {
        return None;
    }

    let token_id = parts.next()?;
    let secret_hex = parts.next()?;

    if parts.next().is_some() {
        return None;
    }

    if token_id.len() != 24 || secret_hex.len() != 64 {
        return None;
    }

    let is_lowercase_hex = |value: &str| {
        value
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    };

    if !is_lowercase_hex(token_id) || !is_lowercase_hex(secret_hex) {
        return None;
    }

    let decoded_secret = hex::decode(secret_hex).ok()?;

    let secret: [u8; 32] = decoded_secret.try_into().ok()?;

    Some(ParsedSourceToken {
        token_id: token_id.to_owned(),
        secret,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_unique_source_tokens() {
        let first = generate_source_token().expect("token generation failed");
        let second = generate_source_token().expect("token generation failed");

        assert_eq!(first.token_id.len(), 24);
        assert_eq!(first.token_hash.len(), 64);

        assert!(first.plaintext.starts_with("snt_"));

        assert_ne!(first.token_id, second.token_id);
        assert_ne!(first.plaintext, second.plaintext);
    }

    #[test]
    fn stores_sha256_of_the_secret() {
        let generated = generate_source_token().expect("token generation failed");

        let secret_prefix = format!("snt_{}_", generated.token_id);

        let secret_hex = generated
            .plaintext
            .strip_prefix(&secret_prefix)
            .expect("invalid token format");

        let secret_bytes = hex::decode(secret_hex).expect("invalid hexadecimal secret");

        let expected_hash = hex::encode(Sha256::digest(secret_bytes));

        assert_eq!(generated.token_hash, expected_hash);
    }

    #[test]
    fn generated_token_has_expected_format() {
        let generated = generate_source_token().expect("token generation failed");

        let parts: Vec<&str> = generated.plaintext.split('_').collect();

        assert_eq!(parts.len(), 3);
        assert_eq!(parts[0], "snt");
        assert_eq!(parts[1].len(), 24);
        assert_eq!(parts[2].len(), 64);
    }

    #[test]
    fn parses_and_verifies_valid_source_token() {
        let generated = generate_source_token().expect("token generation failed");

        let parsed = parse_source_token(&generated.plaintext).expect("valid token should parse");

        assert_eq!(parsed.token_id(), generated.token_id);
        assert!(parsed.verify_hash(&generated.token_hash));
    }

    #[test]
    fn rejects_wrong_secret() {
        let generated = generate_source_token().expect("token generation failed");

        let wrong_token = format!("snt_{}_{}", generated.token_id, "0".repeat(64));

        let parsed = parse_source_token(&wrong_token).expect("token structure should be valid");

        assert!(!parsed.verify_hash(&generated.token_hash));
    }

    #[test]
    fn rejects_malformed_tokens() {
        assert!(parse_source_token("invalid-token").is_none());
        assert!(parse_source_token("snt_short_secret").is_none());
        assert!(parse_source_token(&format!("snt_{}_{}", "z".repeat(24), "a".repeat(64))).is_none());
    }

    #[test]
    fn rejects_modified_token_identifier() {
        // Generate two independent tokens.
        let first = generate_source_token().expect("first token generation failed");

        let second = generate_source_token().expect("second token generation failed");

        // Extract the first token's secret.
        let first_secret = first.plaintext.split('_').nth(2).expect("missing first token secret");

        // Pair the first secret with the second token's identifier.
        let modified_token = format!("snt_{}_{}", second.token_id, first_secret);

        let parsed = parse_source_token(&modified_token).expect("modified token should retain valid structure");

        // The identifier now points to the second token.
        assert_eq!(parsed.token_id(), second.token_id);

        // But its secret does not match the second token's stored hash.
        assert!(!parsed.verify_hash(&second.token_hash));

        // Original token must still verify correctly.
        let original = parse_source_token(&first.plaintext).expect("original token should parse");

        assert!(original.verify_hash(&first.token_hash));
    }
}
