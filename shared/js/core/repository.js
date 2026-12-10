/** Read-only access to a list of records that each have an `id`. */
export class Repository {
  constructor(records) {
    this.records = records;
    this.index = new Map(records.map((record) => [record.id, record]));
  }

  all() {
    return [...this.records];
  }

  byId(id) {
    return this.index.get(id) || null;
  }

  where(predicate) {
    return this.records.filter(predicate);
  }
}
