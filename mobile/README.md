# Cortex Mobile App (React Native)
# Cross-platform iOS and Android application

## Project Structure

```
mobile/
├── src/
│   ├── screens/          # Screen components
│   │   ├── HomeScreen.tsx
│   │   ├── ProjectsScreen.tsx
│   │   ├── WikiScreen.tsx
│   │   ├── SearchScreen.tsx
│   │   └── SettingsScreen.tsx
│   ├── components/       # Reusable components
│   │   ├── WikiPageCard.tsx
│   │   ├── SearchBar.tsx
│   │   └── ProjectCard.tsx
│   ├── navigation/       # Navigation setup
│   │   └── AppNavigator.tsx
│   ├── services/         # API services
│   │   ├── api.ts
│   │   ├── sync.ts
│   │   └── offline.ts
│   ├── store/           # Redux/Zustand store
│   │   ├── projectsSlice.ts
│   │   ├── wikiSlice.ts
│   │   └── authSlice.ts
│   ├── utils/           # Utilities
│   │   ├── storage.ts
│   │   └── voice.ts
│   └── App.tsx          # Root component
├── android/             # Android native code
├── ios/                 # iOS native code
├── package.json
└── README.md
```

## Setup Instructions

### Prerequisites
- Node.js 18+
- React Native CLI
- Xcode (for iOS)
- Android Studio (for Android)

### Installation

```bash
# Install dependencies
npm install

# iOS setup
cd ios && pod install && cd ..

# Run on iOS
npm run ios

# Run on Android
npm run android
```

## Key Features

### 1. Offline-First Architecture
- Local SQLite database for offline storage
- Background sync when online
- Conflict resolution using last-write-wins
- Queue for pending operations

### 2. Voice Input
- Whisper API integration for voice queries
- Real-time transcription
- Multi-language support

### 3. Camera Integration
- Document capture with auto-crop
- OCR for text extraction
- Image optimization before upload

### 4. Push Notifications
- Firebase Cloud Messaging (FCM)
- Apple Push Notification Service (APNs)
- Notification categories: ingest complete, new comment, mention

### 5. Biometric Authentication
- Face ID / Touch ID (iOS)
- Fingerprint / Face unlock (Android)
- Secure token storage in Keychain/Keystore

## Dependencies

```json
{
  "dependencies": {
    "react": "^18.2.0",
    "react-native": "^0.73.0",
    "@react-navigation/native": "^6.1.0",
    "@react-navigation/stack": "^6.3.0",
    "@react-native-async-storage/async-storage": "^1.21.0",
    "react-native-sqlite-storage": "^6.0.1",
    "react-native-voice": "^3.2.4",
    "react-native-camera": "^4.2.1",
    "react-native-push-notification": "^8.1.1",
    "react-native-keychain": "^8.1.2",
    "react-native-biometrics": "^3.0.1",
    "axios": "^1.6.0",
    "zustand": "^4.5.0"
  }
}
```

## API Integration

```typescript
// src/services/api.ts
import axios from 'axios'
import AsyncStorage from '@react-native-async-storage/async-storage'

const API_BASE_URL = 'https://api.cortex.ai'

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
})

// Add auth token to requests
api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('access_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      const refreshToken = await AsyncStorage.getItem('refresh_token')
      if (refreshToken) {
        try {
          const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, {
            refresh_token: refreshToken,
          })
          await AsyncStorage.setItem('access_token', data.access_token)
          await AsyncStorage.setItem('refresh_token', data.refresh_token)
          
          // Retry original request
          error.config.headers.Authorization = `Bearer ${data.access_token}`
          return axios(error.config)
        } catch (refreshError) {
          // Logout user
          await AsyncStorage.clear()
          // Navigate to login
        }
      }
    }
    return Promise.reject(error)
  }
)

export default api
```

## Offline Sync

```typescript
// src/services/sync.ts
import SQLite from 'react-native-sqlite-storage'
import api from './api'

const db = SQLite.openDatabase({ name: 'cortex.db' })

export class SyncService {
  private syncQueue: Array<{
    id: string
    type: 'create' | 'update' | 'delete'
    resource: string
    data: any
    timestamp: number
  }> = []

  async initialize() {
    // Create tables
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS wiki_pages (
        id TEXT PRIMARY KEY,
        project_id TEXT,
        path TEXT,
        title TEXT,
        content TEXT,
        type TEXT,
        updated_at INTEGER,
        synced INTEGER DEFAULT 0
      )
    `)

    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS sync_queue (
        id TEXT PRIMARY KEY,
        type TEXT,
        resource TEXT,
        data TEXT,
        timestamp INTEGER
      )
    `)

    // Load sync queue
    const [results] = await db.executeSql('SELECT * FROM sync_queue')
    this.syncQueue = results.rows.raw()
  }

  async addToQueue(operation: {
    type: 'create' | 'update' | 'delete'
    resource: string
    data: any
  }) {
    const id = Date.now().toString()
    const item = { id, ...operation, timestamp: Date.now() }
    
    this.syncQueue.push(item)
    
    await db.executeSql(
      'INSERT INTO sync_queue (id, type, resource, data, timestamp) VALUES (?, ?, ?, ?, ?)',
      [id, item.type, item.resource, JSON.stringify(item.data), item.timestamp]
    )
  }

  async sync() {
    if (this.syncQueue.length === 0) return

    for (const item of this.syncQueue) {
      try {
        switch (item.type) {
          case 'create':
            await api.post(item.resource, item.data)
            break
          case 'update':
            await api.put(item.resource, item.data)
            break
          case 'delete':
            await api.delete(item.resource)
            break
        }

        // Remove from queue
        await db.executeSql('DELETE FROM sync_queue WHERE id = ?', [item.id])
        this.syncQueue = this.syncQueue.filter((i) => i.id !== item.id)
      } catch (error) {
        console.error('Sync failed for item:', item.id, error)
        // Keep in queue for retry
      }
    }
  }

  async downloadWikiPages(projectId: string) {
    const { data } = await api.get(`/projects/${projectId}/wiki`)
    
    for (const page of data.data) {
      await db.executeSql(
        `INSERT OR REPLACE INTO wiki_pages 
         (id, project_id, path, title, content, type, updated_at, synced) 
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          page.id,
          projectId,
          page.path,
          page.title,
          page.content,
          page.type,
          page.updated_at,
        ]
      )
    }
  }
}
```

## Voice Input

```typescript
// src/services/voice.ts
import Voice from '@react-native-voice/voice'
import api from './api'

export class VoiceService {
  private isRecording = false

  async startRecording(onResult: (text: string) => void) {
    try {
      await Voice.start('en-US')
      this.isRecording = true

      Voice.onSpeechResults = (event) => {
        if (event.value && event.value[0]) {
          onResult(event.value[0])
        }
      }
    } catch (error) {
      console.error('Voice recording failed:', error)
    }
  }

  async stopRecording() {
    try {
      await Voice.stop()
      this.isRecording = false
    } catch (error) {
      console.error('Stop recording failed:', error)
    }
  }

  async transcribeAudio(audioUri: string): Promise<string> {
    const formData = new FormData()
    formData.append('audio', {
      uri: audioUri,
      type: 'audio/m4a',
      name: 'recording.m4a',
    })

    const { data } = await api.post('/transcribe', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })

    return data.text
  }
}
```

## Push Notifications

```typescript
// src/services/notifications.ts
import PushNotification from 'react-native-push-notification'
import messaging from '@react-native-firebase/messaging'

export class NotificationService {
  async initialize() {
    // Request permission
    const authStatus = await messaging().requestPermission()
    const enabled =
      authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
      authStatus === messaging.AuthorizationStatus.PROVISIONAL

    if (enabled) {
      // Get FCM token
      const token = await messaging().getToken()
      console.log('FCM Token:', token)
      
      // Send token to backend
      await api.post('/devices/register', { token })
    }

    // Handle foreground notifications
    messaging().onMessage(async (remoteMessage) => {
      PushNotification.localNotification({
        title: remoteMessage.notification?.title,
        message: remoteMessage.notification?.body || '',
      })
    })

    // Handle background notifications
    messaging().setBackgroundMessageHandler(async (remoteMessage) => {
      console.log('Background message:', remoteMessage)
    })
  }
}
```

## Performance Optimization

- **Image caching**: Use react-native-fast-image
- **List virtualization**: Use FlatList with proper optimization
- **Bundle size**: Code splitting and lazy loading
- **Memory management**: Proper cleanup in useEffect
- **Network optimization**: Request batching and debouncing

## Testing

```bash
# Unit tests
npm run test

# E2E tests (Detox)
npm run test:e2e:ios
npm run test:e2e:android
```

## Build & Release

```bash
# iOS
cd ios
fastlane beta  # TestFlight
fastlane release  # App Store

# Android
cd android
./gradlew bundleRelease  # AAB for Play Store
```

## Environment Variables

```
# .env
API_BASE_URL=https://api.cortex.ai
WS_BASE_URL=wss://ws.cortex.ai
SENTRY_DSN=https://...
```
