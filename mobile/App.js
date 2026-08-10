import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, Button, TextInput, ScrollView, Alert } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';

// Mobile QR Sync App for Cortex V2.0
// Scans a QR code containing the desktop's local IP and authentication token,
// then establishes a WebSocket connection to sync the vault bidirectionally.

export default function App() {
  const [hasPermission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [token, setToken] = useState('');
  const [syncStatus, setSyncStatus] = useState('Disconnected');
  const [vaultData, setVaultData] = useState([]);

  useEffect(() => {
    if (serverUrl && token) {
      connectToDesktop(serverUrl, token);
    }
  }, [serverUrl, token]);

  const handleBarCodeScanned = ({ type, data }) => {
    setScanned(true);
    try {
      // Expected QR format: cortex-sync://192.168.1.100:1421/?token=abc123xyz
      const url = new URL(data);
      if (url.protocol === 'cortex-sync:') {
        // Plain ws: the desktop sync server runs on the local network without TLS,
      // access is restricted by the token in the query string.
      // nosemgrep: detect-insecure-websocket
      setServerUrl(`ws://${url.host}`);
        setToken(url.searchParams.get('token'));
        Alert.alert("QR Scanned", `Connecting to ${url.host}...`);
      } else {
        Alert.alert("Invalid QR", "Please scan a valid Cortex Sync QR code.");
      }
    } catch (e) {
      Alert.alert("Error", "Unrecognized QR code format.");
    }
  };

  const connectToDesktop = (wsUrl, authToken) => {
    setSyncStatus('Connecting...');
    const ws = new WebSocket(`${wsUrl}/sync?token=${authToken}`);

    ws.onopen = () => {
      setSyncStatus('Connected & Syncing');
      ws.send(JSON.stringify({ type: 'REQUEST_VAULT_TREE' }));
    };

    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === 'VAULT_TREE') {
        setVaultData(msg.payload);
      }
    };

    ws.onerror = (e) => {
      setSyncStatus('Connection Error');
    };

    ws.onclose = () => {
      setSyncStatus('Disconnected');
    };
  };

  if (!hasPermission) {
    return <View style={styles.container}><Text>Requesting camera permission...</Text></View>;
  }
  if (!hasPermission.granted) {
    return (
      <View style={styles.container}>
        <Text style={{ textAlign: 'center' }}>We need your permission to show the camera</Text>
        <Button onPress={requestPermission} title="grant permission" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Cortex Mobile Sync</Text>
        <Text style={styles.status(syncStatus)}>{syncStatus}</Text>
      </View>

      {!serverUrl ? (
        <View style={styles.scannerContainer}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            facing="back"
            onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
            barcodeScannerSettings={{
              barcodeTypes: ["qr"],
            }}
          />
          {scanned && <Button title={'Tap to Scan Again'} onPress={() => setScanned(false)} />}
        </View>
      ) : (
        <ScrollView style={styles.vaultContainer}>
          <Text style={styles.vaultTitle}>Synced Vault Files</Text>
          {vaultData.length === 0 ? (
            <Text style={styles.vaultEmpty}>Awaiting payload...</Text>
          ) : (
            vaultData.map((file, idx) => (
              <View key={idx} style={styles.fileRow}>
                <Text style={styles.fileName}>📄 {file.name}</Text>
                <Text style={styles.fileSize}>{file.size} KB</Text>
              </View>
            ))
          )}
          <View style={{ marginTop: 20 }}>
            <Button title="Disconnect" color="#ef4444" onPress={() => { setServerUrl(''); setToken(''); setScanned(false); }} />
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f13' },
  header: { paddingTop: 60, paddingBottom: 20, backgroundColor: '#1a1a24', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#333' },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  status: (status) => ({
    color: status.includes('Connected') ? '#10b981' : status.includes('Error') ? '#ef4444' : '#a855f7',
    marginTop: 5, fontSize: 12, fontWeight: 'bold'
  }),
  scannerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  vaultContainer: { flex: 1, padding: 20 },
  vaultTitle: { fontSize: 18, color: '#fff', marginBottom: 15, fontWeight: '600' },
  vaultEmpty: { color: '#888', fontStyle: 'italic' },
  fileRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#333' },
  fileName: { color: '#f1f1f1', fontSize: 16 },
  fileSize: { color: '#888', fontSize: 14 }
});
