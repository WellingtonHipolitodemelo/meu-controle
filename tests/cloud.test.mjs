import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState } from '../src/modules.mjs';
import { canImportLegacy, cloudRecord, remotePayload, restoreLocalPhotos, serviceMessage, userStorageKey } from '../src/cloud-state.mjs';
import { cloudRepository } from '../src/cloud-repository.mjs';

const alice = { uid: 'alice', email: 'alice@example.test' }, bob = { uid: 'bob', email: 'bob@example.test' };
function backend() {
  const records = new Map();
  let unavailable = false;
  const repo = cloudRepository({
    async read(user) { if (unavailable) throw new Error('offline'); return records.get(user.uid) ?? null; },
    async transact(user, action) {
      if (unavailable) throw new Error('offline');
      let pending;
      const result = await action({ read: async () => records.get(user.uid) ?? null, write: value => { pending = value; } });
      if (pending) records.set(user.uid, pending);
      return result;
    },
    timestamp: () => 'SERVER_TIME',
  });
  return { repo, records, offline: () => { unavailable = true; } };
}
test('nova conta tem perfil próprio e cópias locais isoladas por uid', () => {
  assert.equal(cloudRecord(null, alice).state.profile.email, alice.email);
  assert.equal(cloudRecord(null, bob).state.profile.name, 'bob');
  assert.notEqual(userStorageKey(alice.uid), userStorageKey(bob.uid));
});
test('salva e reabre todos os módulos com confirmação remota e revisão crescente', async () => {
  const { repo, records } = backend(), initial = await repo.load(alice);
  const state = { ...initial.state, accounts: [{ id: 'a', name: 'Banco', initialCents: 12000 }] };
  assert.equal(await repo.save(alice, state, initial.revision), 1);
  const reopened = await repo.load(alice);
  assert.deepEqual(reopened.state, state);
  assert.equal(reopened.revision, 1);
  assert.equal(records.get('alice').updatedAt, 'SERVER_TIME');
  assert.equal(await repo.save(alice, { ...state, accounts: [] }, 1), 2);
  assert.equal((await repo.load(bob)).state.accounts.length, 0);
});
test('outro aparelho não sobrescreve alteração de uma revisão mais recente', async () => {
  const { repo } = backend(), state = emptyState();
  await repo.save(alice, state, 0);
  const deviceA = await repo.load(alice), deviceB = await repo.load(alice);
  await repo.save(alice, { ...state, profile: { ...state.profile, name: 'Atualizado' } }, deviceA.revision);
  await assert.rejects(repo.save(alice, state, deviceB.revision), { code: 'cloud/conflict' });
  assert.equal((await repo.load(alice)).state.profile.name, 'Atualizado');
});
test('falha remota não altera registros e dado inválido não é enviado', async () => {
  const { repo, records, offline } = backend(), state = emptyState();
  await repo.save(alice, state, 0);
  await assert.rejects(repo.save(alice, { ...state, categories: [] }, 1));
  offline();
  await assert.rejects(repo.save(alice, { ...state, accounts: [] }, 1), /offline/);
  assert.equal(records.get('alice').revision, 1);
});
test('fotos locais não vão ao servidor e são recuperadas apenas por id no cache informado', () => {
  const state = { ...emptyState(), shopping: [{ id: 'list', name: 'Lista', items: [], receiptUri: 'file:///private/photo.jpg' }] };
  const remote = JSON.parse(remotePayload(state));
  assert.equal(remote.shopping[0].receiptUri, '');
  assert.equal(state.shopping[0].receiptUri, 'file:///private/photo.jpg');
  assert.equal(restoreLocalPhotos(remote, state).shopping[0].receiptUri, state.shopping[0].receiptUri);
  assert.equal(restoreLocalPhotos(remote, null).shopping[0].receiptUri, '');
  assert.equal(restoreLocalPhotos({ ...remote, shopping: [] }, state).shopping.length, 0);
});
test('limite remoto usa bytes UTF-8 e impede documentos grandes', () => {
  const state = emptyState();
  state.profile.name = 'á'.repeat(400000);
  assert.throws(() => remotePayload(state), /limite/);
});
test('importação não substitui conta que já tenha dados', () => {
  assert.equal(canImportLegacy(emptyState()), true);
  assert.equal(canImportLegacy({ ...emptyState(), accounts: [{ id: 'a', name: 'A', initialCents: 0 }] }), false);
});
test('dados remotos corrompidos são rejeitados e erros de acesso são explicados', () => {
  assert.throws(() => cloudRecord({ schema: 1, revision: 0, payload: '{}' }, alice));
  assert.throws(() => cloudRecord({ schema: 1, revision: 1, payload: '{}' }, alice));
  assert.match(serviceMessage({ code: 'permission-denied' }), /regras/);
  assert.match(serviceMessage({ code: 'auth/invalid-credential' }), /incorretos/);
});
