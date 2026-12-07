import { Snapshot } from "../domain/models";
export interface LocalStorage {
  load(): Promise<Snapshot>;
  save(snapshot: Snapshot): Promise<void>;
  update?(change: (snapshot: Snapshot) => Snapshot): Promise<Snapshot>;
}
