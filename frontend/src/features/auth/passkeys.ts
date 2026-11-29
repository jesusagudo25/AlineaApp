import { authApi, isRecord } from './api';

export function passkeysSupported(): boolean {
  return window.isSecureContext && typeof PublicKeyCredential !== 'undefined' && !!navigator.credentials;
}
function bytes(value: unknown): ArrayBuffer {
  if (typeof value !== 'string') throw new Error('Opciones de Passkey no válidas.');
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, c => c.charCodeAt(0)).buffer;
}
function encoded(buffer: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function descriptors(value: unknown): PublicKeyCredentialDescriptor[] {
  if (!Array.isArray(value)) return [];
  return value.map(item => {
    if (!isRecord(item) || item.type !== 'public-key') throw new Error('Credencial no válida.');
    return { type: 'public-key', id: bytes(item.id) };
  });
}
export async function usePasskey(purpose: 'register' | 'login' | 'reauth', name?: string, signal?: AbortSignal): Promise<void> {
  if (!passkeysSupported()) throw new Error('Usa un navegador compatible en una conexión segura o entra con un código por correo.');
  const value = await authApi(`/passkeys/${purpose}/options`, {}, signal);
  if (!isRecord(value) || typeof value.ceremonyId !== 'string' || !isRecord(value.options)) throw new Error('Opciones de Passkey no válidas.');
  const o = value.options;
  let credential: Credential | null;
  if (purpose === 'register') {
    if (!isRecord(o.rp) || typeof o.rp.id !== 'string' || typeof o.rp.name !== 'string' || !isRecord(o.user) || typeof o.user.name !== 'string'
      || typeof o.user.displayName !== 'string' || !Array.isArray(o.pubKeyCredParams)) throw new Error('Opciones de registro no válidas.');
    const params: PublicKeyCredentialParameters[] = o.pubKeyCredParams.map(p => {
      if (!isRecord(p) || typeof p.alg !== 'number' || p.type !== 'public-key') throw new Error('Algoritmo no válido.');
      return { type: 'public-key', alg: p.alg };
    });
    credential = await navigator.credentials.create({ signal, publicKey: {
      rp: { id: o.rp.id, name: o.rp.name }, user: { id: bytes(o.user.id), name: o.user.name, displayName: o.user.displayName },
      challenge: bytes(o.challenge), pubKeyCredParams: params, excludeCredentials: descriptors(o.excludeCredentials),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, attestation: 'none', timeout: 120000,
    } });
  } else {
    if (typeof o.rpId !== 'string') throw new Error('Dominio de Passkey no válido.');
    credential = await navigator.credentials.get({ signal, publicKey: { challenge: bytes(o.challenge), rpId: o.rpId,
      allowCredentials: descriptors(o.allowCredentials), userVerification: 'required', timeout: 120000 } });
  }
  if (!(credential instanceof PublicKeyCredential)) throw new Error('No se completó la verificación. Puedes usar un código por correo.');
  const response = credential.response;
  const serialized = {
    id: credential.id, rawId: encoded(credential.rawId), type: credential.type, authenticatorAttachment: credential.authenticatorAttachment,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: response instanceof AuthenticatorAttestationResponse
      ? { clientDataJSON: encoded(response.clientDataJSON), attestationObject: encoded(response.attestationObject), transports: response.getTransports?.() ?? [] }
      : response instanceof AuthenticatorAssertionResponse
        ? { clientDataJSON: encoded(response.clientDataJSON), authenticatorData: encoded(response.authenticatorData), signature: encoded(response.signature), userHandle: response.userHandle ? encoded(response.userHandle) : null }
        : null,
  };
  if (!serialized.response) throw new Error('Respuesta del dispositivo no válida.');
  await authApi(`/passkeys/${purpose}/finish`, { ceremonyId: value.ceremonyId, credentialJson: JSON.stringify(serialized), ...(name ? { name } : {}) }, signal);
}

export function passkeyMessage(error: unknown): string {
  if (error instanceof DOMException && ['NotAllowedError', 'AbortError'].includes(error.name)) return 'No se completó la verificación. Inténtalo de nuevo o usa un código por correo.';
  if (error instanceof DOMException && error.name === 'InvalidStateError') return 'Ya tienes una Passkey en este dispositivo. Puedes cambiar su nombre o usar otro dispositivo.';
  if (error instanceof DOMException) return 'El dispositivo no pudo completar la Passkey. Prueba de nuevo o usa un código por correo.';
  return error instanceof Error ? error.message : 'No pudimos completar la operación.';
}
