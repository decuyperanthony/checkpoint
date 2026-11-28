import { Schema } from "effect";

// A creation with an id already used by something else. Sending the same creation again is not
// one: it answers what the first one created.
export class IdTaken extends Schema.TaggedError<IdTaken>()("IdTaken", { id: Schema.String }, { httpApiStatus: 409 }) {}
