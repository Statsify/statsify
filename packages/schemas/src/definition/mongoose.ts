/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import mongoose, { type Model, Schema, type SchemaDefinition } from "mongoose";
import { isStored } from "./fields.js";
import type { AnySchema, ModelSchema, ObjectSchema, s } from "./s.js";

const getType = (field: AnySchema): unknown => {
  switch (field.kind) {
    case "number":
      return Number;
    case "string":
      return String;
    case "boolean":
      return Boolean;
    case "date":
      return Date;
    case "array":
      return [getType(field.element)];
    case "record":
      return Schema.Types.Mixed;
    case "object":
      return toMongoose(field);
  }
};

/** `id` gives the document an `_id` of its own, which `Model.create` needs */
export function toMongoose(schema: ObjectSchema, { id = false } = {}): Schema {
  const definition: SchemaDefinition = {};

  for (const [key, field] of Object.entries(schema.definition)) {
    if (!isStored(field)) continue;

    const { optional, index, lowercase, defaultNow } = field.meta;

    definition[key] = {
      type: getType(field),
      required: !optional,
      ...(index && { index: true, ...index }),
      ...(lowercase && { lowercase }),
      ...(defaultNow && { default: Date.now }),
    };
  }

  // Nested objects have never had an `_id`, and documents written with replaceOne get theirs from Mongo
  return new Schema(definition, { _id: id });
}

export function getModel<S extends ModelSchema>(
  schema: S,
  { name = schema.name, collection }: { name?: string; collection?: string } = {}
): Model<s.infer<S>> {
  // Several services share a model, and compiling a name twice throws OverwriteModelError
  return mongoose.models[name] ?? mongoose.model(name, toMongoose(schema), collection);
}
