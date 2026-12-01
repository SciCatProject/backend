import {
  getSwaggerPublishedDataFilterContent,
  getSwaggerPublishedDataLimitsContent,
} from "./published-data-filter-content";

describe("Published data Swagger filter content", () => {
  const originalDisabled = process.env.SDK_PACKAGE_SWAGGER_HELPERS_DISABLED;

  beforeEach(() => {
    delete process.env.SDK_PACKAGE_SWAGGER_HELPERS_DISABLED;
  });

  afterEach(() => {
    if (originalDisabled === undefined) {
      delete process.env.SDK_PACKAGE_SWAGGER_HELPERS_DISABLED;
    } else {
      process.env.SDK_PACKAGE_SWAGGER_HELPERS_DISABLED = originalDisabled;
    }
  });

  it("documents supported list filters without dataset relations", () => {
    const content = getSwaggerPublishedDataFilterContent();
    expect(content).toMatchObject({
      "application/json": {
        schema: {
          type: "object",
          properties: {
            where: { example: { status: "registered" } },
            fields: { type: "array" },
            limits: { properties: { sort: { type: "object" } } },
          },
        },
      },
    });
    expect(content?.["application/json"].schema).not.toHaveProperty(
      "properties.include",
    );
  });

  it("documents only conditions and count pagination for count", () => {
    const schema =
      getSwaggerPublishedDataFilterContent(true)?.["application/json"].schema;
    expect(schema).toHaveProperty("properties.where");
    expect(schema).toHaveProperty("properties.limits.properties.limit");
    expect(schema).toHaveProperty("properties.limits.properties.skip");
    expect(schema).not.toHaveProperty("properties.fields");
    expect(schema).not.toHaveProperty("properties.limits.properties.sort");
  });

  it("documents legacy limits as JSON", () => {
    expect(getSwaggerPublishedDataLimitsContent()).toHaveProperty(
      "application/json.schema.properties.order",
    );
  });

  it("marks order as deprecated and directs callers to sort", () => {
    const expectedOrder = {
      deprecated: true,
      description: expect.stringContaining("Migrate to sort"),
    };
    expect(getSwaggerPublishedDataLimitsContent()).toMatchObject({
      "application/json": {
        schema: { properties: { order: expectedOrder } },
      },
    });
    expect(getSwaggerPublishedDataFilterContent()).toMatchObject({
      "application/json": {
        schema: {
          properties: {
            limits: { properties: { order: expectedOrder } },
          },
        },
      },
    });
  });

  it("omits JSON content for SDK generation", () => {
    process.env.SDK_PACKAGE_SWAGGER_HELPERS_DISABLED = "true";
    expect(getSwaggerPublishedDataFilterContent()).toBeUndefined();
    expect(getSwaggerPublishedDataFilterContent(true)).toBeUndefined();
    expect(getSwaggerPublishedDataLimitsContent()).toBeUndefined();
  });
});
