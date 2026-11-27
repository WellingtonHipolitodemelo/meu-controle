import { decodeState, emptyState } from './modules.mjs';

export const CLOUD_LIMIT = 750000;
export const userStorageKey = uid => `@meu-controle/cloud/${uid}/v1`;

// Arquivos e imagens base64 permanecem no aparelho; não são referências portáveis.
export function remotePayload(state) {
  decodeState(JSON.stringify(state));
  const payload = JSON.stringify(state, (key, value) => key === 'receiptUri' ? '' : value);
  const bytes = encodeURIComponent(payload).replace(/%[A-F\d]{2}|./g, 'x').length;
  if (bytes > CLOUD_LIMIT) throw new Error('O limite de dados desta edição foi atingido. Exporte seus registros antes de continuar.');
  return payload;
}

export function restoreLocalPhotos(remote, local) {
  if (!local) return remote;
  const result = { ...remote };
  for (const key of ['transactions', 'shopping']) {
    const photos = new Map(local[key].filter(item => item.receiptUri).map(item => [item.id, item.receiptUri]));
    result[key] = remote[key].map(item => photos.has(item.id) ? { ...item, receiptUri: photos.get(item.id) } : item);
  }
  return result;
}

export function cloudRecord(record, user) {
  if (!record) {
    const state = emptyState();
    state.profile = { ...state.profile, name: user.displayName || user.email.split('@')[0], email: user.email };
    return { state, revision: 0 };
  }
  if (record.schema !== 1 || !Number.isSafeInteger(record.revision) || record.revision < 1 || typeof record.payload !== 'string') throw new Error('O registro remoto é inválido. Os dados foram preservados.');
  return { state: decodeState(record.payload), revision: record.revision };
}

export function assertRevision(actual, expected) {
  if (actual !== expected) {
    const error = new Error('Os dados foram alterados em outro acesso. Feche o formulário e toque em Atualizar dados antes de tentar novamente.');
    error.code = 'cloud/conflict';
    throw error;
  }
}

export function canImportLegacy(state) {
  return ['transactions', 'recurring', 'goals', 'investments', 'shopping', 'debts', 'accounts', 'cards', 'cardPayments'].every(key => state[key].length === 0);
}

export function serviceMessage(error) {
  const messages = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/invalid-login-credentials': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'Informe um e-mail válido.',
    'auth/email-already-in-use': 'Este e-mail já possui uma conta. Entre ou recupere sua senha.',
    'auth/weak-password': 'Use uma senha de pelo menos 6 caracteres.',
    'auth/password-does-not-meet-requirements': 'A senha não atende à política configurada no Firebase.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
    'auth/network-request-failed': 'Não foi possível conectar. Verifique sua internet.',
    'auth/user-disabled': 'Esta conta foi desativada.',
    'auth/operation-not-allowed': 'Ative o acesso por e-mail e senha no Firebase Authentication.',
    'auth/invalid-api-key': 'Revise a configuração pública do Firebase.',
    'permission-denied': 'Acesso ao banco negado. Confira as regras do Firestore para esta conta.',
    'unavailable': 'Banco remoto indisponível. Verifique sua internet e tente novamente.',
    'deadline-exceeded': 'O banco demorou a responder. Atualize os dados antes de repetir a operação.',
  };
  return messages[error?.code] || error?.message || 'Não foi possível concluir. Tente novamente.';
}
