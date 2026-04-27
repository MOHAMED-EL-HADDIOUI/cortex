use aes_gcm::{
    aead::{Aead, KeyInit, OsRng},
    Aes256Gcm, Key, Nonce,
};
use aes_gcm::aead::rand_core::RngCore;

// In a real application, you'd get this securely from the system keychain
// or prompt the user for a master password to derive it.
// For the sake of this blueprint, we use a constant dev key.
const CONST_KEY: &[u8; 32] = b"cortex_v2_ultra_secure_dev_key_!";

#[tauri::command]
pub async fn vault_encrypt(content: String) -> Result<Vec<u8>, String> {
    let key: &Key<Aes256Gcm> = CONST_KEY.into();
    let cipher = Aes256Gcm::new(key);

    let mut nonce_bytes = [0u8; 12];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    match cipher.encrypt(nonce, content.as_bytes()) {
        Ok(ciphertext) => {
            let mut final_payload = nonce_bytes.to_vec();
            final_payload.extend(ciphertext);
            Ok(final_payload)
        }
        Err(e) => Err(format!("Encryption failed: {}", e)),
    }
}

#[tauri::command]
pub async fn vault_decrypt(payload: Vec<u8>) -> Result<String, String> {
    if payload.len() < 12 {
        return Err("Payload too small to contain nonce".into());
    }

    let key: &Key<Aes256Gcm> = CONST_KEY.into();
    let cipher = Aes256Gcm::new(key);

    let (nonce_bytes, ciphertext) = payload.split_at(12);
    let nonce = Nonce::from_slice(nonce_bytes);

    match cipher.decrypt(nonce, ciphertext) {
        Ok(plaintext) => {
            String::from_utf8(plaintext).map_err(|e| format!("Invalid UTF-8: {}", e))
        }
        Err(e) => Err(format!("Decryption failed: {}", e)),
    }
}
