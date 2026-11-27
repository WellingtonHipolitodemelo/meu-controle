import { Platform } from 'react-native';
import { startActivityAsync } from 'expo-intent-launcher';
import { requireOptionalNativeModule } from 'expo';
import { recognizeAndroidSpeech } from './voice.mjs';
import { recognizeNativeSpeech } from './native-speech.mjs';

export default async function listen(options = {}) {
  if (Platform.OS !== 'android') throw new Error('Este botão de voz está disponível no Android. Neste aparelho, use Digitar pedido.');
  const native = requireOptionalNativeModule('ExpoSpeechRecognition');
  if (native) return recognizeNativeSpeech(native, options);
  // Expo Go não inclui o módulo de reconhecimento direto. O APK usa o caminho acima.
  return recognizeAndroidSpeech(startActivityAsync);
}
