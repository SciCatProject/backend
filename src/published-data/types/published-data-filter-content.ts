import {
  ContentObject,
  SchemaObject,
} from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
import { parseBoolean } from "src/common/utils";

export const PUBLISHED_DATA_LIMITS_SCHEMA: SchemaObject = {
  type: "object",
  properties: {
    limit: { type: "number", example: 20 },
    skip: { type: "number", example: 0 },
    sort: {
      type: "object",
      additionalProperties: { type: "string", enum: ["asc", "desc"] },
      example: { createdAt: "desc" },
    },
    order: {
      type: "string",
      deprecated: true,
      description:
        'Legacy sorting option. Migrate to sort (e.g. {"createdAt":"desc"}). ' +
        "Ignored when sort is supplied.",
      example: "createdAt:desc",
    },
  },
};

// Like the dataset helper, omit JSON content during SDK package generation.
export const getSwaggerPublishedDataLimitsContent = ():
  ContentObject | undefined => {
  if (parseBoolean(process.env.SDK_PACKAGE_SWAGGER_HELPERS_DISABLED ?? false)) {
    return undefined;
  }
  return { "application/json": { schema: PUBLISHED_DATA_LIMITS_SCHEMA } };
};

export const getSwaggerPublishedDataFilterContent = (
  count = false,
): ContentObject | undefined => {
  if (parseBoolean(process.env.SDK_PACKAGE_SWAGGER_HELPERS_DISABLED ?? false)) {
    return undefined;
  }

  const properties: Record<string, SchemaObject> = {
    where: {
      type: "object",
      additionalProperties: true,
      example: {
        status: "registered",
        createdAt: { gte: "2026-10-01T00:00:00.000Z" },
        "metadata.wf_02_data_files_public.value": { $ne: true },
      },
    },
    limits: count
      ? {
          type: "object",
          description:
            "Limit and skip apply to the count, not just list results.",
          properties: {
            limit: PUBLISHED_DATA_LIMITS_SCHEMA.properties!.limit,
            skip: PUBLISHED_DATA_LIMITS_SCHEMA.properties!.skip,
          },
        }
      : PUBLISHED_DATA_LIMITS_SCHEMA,
  };

  if (!count) {
    properties.fields = {
      type: "array",
      items: { type: "string" },
      example: ["doi", "title", "createdAt", "status"],
    };
  }

  return {
    "application/json": { schema: { type: "object", properties } },
  };
};
