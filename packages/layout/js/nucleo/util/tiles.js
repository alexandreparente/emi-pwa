/** Valida a raiz de um serviço STAC (https). Retorna { ok, url, host, pattern } ou { ok:false, error } */
export function parseStacRoot(text) {
    const raw = String(text || '').trim();
    if (!raw) return { ok: false, error: 'Informe o endereço do serviço STAC.' };
    if (!/^https:\/\//i.test(raw)) return { ok: false, error: 'O endereço deve começar com https://' };
    let u;
    try { u = new URL(raw); } catch { return { ok: false, error: 'Endereço inválido.' }; }
    if (u.username || u.password) return { ok: false, error: 'O endereço não pode conter usuário e senha.' };
    if (!u.hostname.includes('.')) return { ok: false, error: 'Informe o endereço completo do servidor.' };
    u.hash = ''; u.search = '';
    const url = u.href.endsWith('/') ? u.href : u.href + '/';
    return { ok: true, url, host: u.hostname, pattern: 'https://' + u.hostname + '/*' };
}
