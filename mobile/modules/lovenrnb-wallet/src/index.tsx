import { Platform, requireNativeViewManager } from 'expo-modules-core'
import { requireOptionalNativeModule } from 'expo-modules-core'
import type { ComponentType } from 'react'
import type { ViewProps } from 'react-native'

type Native = {
  canAddPasses(): boolean
  hasPass(base64: string): Promise<boolean>
  viewPass(base64: string): Promise<boolean>
  addPass(base64: string): Promise<'added' | 'cancelled'>
}

// Null on Android, in Expo Go, or in a build made before this module existed.
const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('LovenrnbWallet') : null

export const walletAvailable = native != null
export const canAddPasses = (): boolean => { try { return native?.canAddPasses() ?? false } catch { return false } }
export const hasPass = async (base64: string): Promise<boolean> => (native ? native.hasPass(base64) : false)
export const viewPass = async (base64: string): Promise<boolean> => (native ? native.viewPass(base64) : false)
export const addPass = async (base64: string): Promise<'added' | 'cancelled'> => {
  if (!native) throw new Error('Wallet module is not in this build')
  return native.addPass(base64)
}

type ButtonProps = ViewProps & { onPress?: () => void }
const NativeButton: ComponentType<{ onPress?: (e: unknown) => void } & ViewProps> | null =
  native ? requireNativeViewManager('LovenrnbWallet') : null

/** Apple's official "Add to Apple Wallet" button (PKAddPassButton). */
export function AddToWalletButton({ onPress, style, ...rest }: ButtonProps) {
  if (!NativeButton) return null
  return <NativeButton {...rest} style={style} onPress={() => onPress?.()} />
}
