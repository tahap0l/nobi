// Sessions on other machines, and in containers of this one (src-tauri/src/far.rs).
//
// Rust names them: `ssh://prod#<the agent's own number>`, and their folders `ssh://prod/srv/shop`. Nothing on this
// computer can come by such a name, and nothing that a session says of itself goes into it. So the name is what the
// island goes by, wherever it says on which machine something would run.

export interface Far {
  /** `ssh`: a machine of the user's; `docker`: a container on this computer. */
  kind: "ssh" | "docker";
  /** As the user calls it in their `~/.ssh/config`, or as the container is called. */
  name: string;
}

const A_NAME = /^(ssh|docker):\/\/([A-Za-z0-9][A-Za-z0-9._-]{0,127})(?=[#/]|$)/;

/** Whose session or folder goes by this name; null for one of this computer's. */
export function farOf(name: string | null | undefined): Far | null {
  const its = A_NAME.exec(name ?? "");
  return its && { kind: its[1] as Far["kind"], name: its[2] };
}

/** The folder as that machine has it: `/srv/shop`. One of this computer's stays what it is. */
export const pathThere = (folder: string): string => folder.replace(A_NAME, "") || folder;

/** Whether the line to a machine is down, by `kind://name`: what its sessions do nobody knows then. */
const down = new Set<string>();
const key = ({ kind, name }: Far) => `${kind}://${name}`;

export function lineIs(far: Far, up: boolean): void {
  if (up) down.delete(key(far));
  else down.add(key(far));
}

export const isDown = (far: Far | null): boolean => !!far && down.has(key(far));
