import { assertRevision, cloudRecord, remotePayload } from './cloud-state.mjs';

// A transação recebe um adaptador do SDK para permitir testar concorrência e falhas.
export function cloudRepository({ read, transact, timestamp }) {
  return {
    async load(user) { return cloudRecord(await read(user), user); },
    async save(user, state, expectedRevision) {
      const payload = remotePayload(state);
      return transact(user, async transaction => {
        const current = cloudRecord(await transaction.read(), user);
        assertRevision(current.revision, expectedRevision);
        const revision = current.revision + 1;
        transaction.write({ schema: 1, revision, payload, updatedAt: timestamp() });
        return revision;
      });
    },
  };
}
