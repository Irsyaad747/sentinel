use sha2::{Digest, Sha256};

pub struct GeneratedSourceToken {
    pub token_id: String,
    pub plaintext: String,
    pub token_hash: String,
}

pub fn generate_source_token() -> Result<GeneratedSourceToken, std::io::Error> {
    // 96-bit public identifier.
    let mut identifier_bytes = [0u8; 12];

    // 256-bit secret.
    let mut secret_bytes = [0u8; 32];

    getrandom::fill(&mut identifier_bytes)
        .map_err(|_| std::io::Error::other("Unable to generate secure token identifier"))?;

    getrandom::fill(&mut secret_bytes).map_err(|_| std::io::Error::other("Unable to generate secure token secret"))?;

    let token_id = hex::encode(identifier_bytes);
    let secret = hex::encode(secret_bytes);

    // Store only the SHA-256 digest, never the plaintext secret.
    let token_hash = hex::encode(Sha256::digest(&secret_bytes));

    let plaintext = format!("snt_{token_id}_{secret}");

    Ok(GeneratedSourceToken {
        token_id,
        plaintext,
        token_hash,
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
}
