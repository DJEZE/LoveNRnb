import { Platform, requireOptionalNativeModule } from 'expo-modules-core'

type Native = {
  isSupported(): boolean
  presentEducation(): Promise<'presented' | 'unsupported' | 'unavailable'>
}

// Null on Android, in Expo Go, or in a build made before this module existed.
export const nativeTapToPayEducation =
  Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('TapToPayEducation') : null
