import { HttpService } from "@nestjs/axios";
import { HttpException, HttpStatus, Logger } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { Test, TestingModule } from "@nestjs/testing";
import { Request } from "express";
import { throwError } from "rxjs";
import { AttachmentsService } from "src/attachments/attachments.service";
import { CaslAbilityFactory } from "src/casl/casl-ability.factory";
import { DatasetsService } from "src/datasets/datasets.service";
import { DatasetsV4Controller } from "src/datasets/datasets.v4.controller";
import { ProposalsService } from "src/proposals/proposals.service";
import { PublishedDataStatus } from "./interfaces/published-data.interface";
import { PublishedDataService } from "./published-data.service";
import { PublishedDataV4Controller } from "./published-data.v4.controller";
import { PublishedData } from "./schemas/published-data.schema";
import { ValidatorService } from "./validator.service";
import { V4_FILTER_PIPE } from "./pipes/filter.pipe";
import { RegisteredFilterPipe } from "./pipes/registered.pipe";
import { parseLimitFilters } from "src/common/utils";
import { DECORATORS } from "@nestjs/swagger/dist/constants";
import { ParameterObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

class AttachmentsServiceMock {}

class DatasetsServiceMock {}
class DatasetsControllerMock {
  findByIdAndUpdate = jest.fn().mockResolvedValue({});
}

class HttpServiceMock {
  request = jest.fn();
}

class ProposalsServiceMock {}

class PublishedDataServiceMock {
  findAll = jest.fn().mockResolvedValue([]);
  findOne = jest.fn();
  update = jest.fn();
}

class CaslAbilityFactoryMock {
  publishedDataAccess = jest.fn().mockReturnValue({ cannot: () => false });
}

class ValidatorServiceMock {
  validate = jest.fn().mockResolvedValue(undefined);
}

const defaultConfig: Record<string, unknown> = {
  publicURLprefix: "https://doi.ess.eu/detail/",
};
let config: Record<string, unknown> = { ...defaultConfig };

class ConfigServiceMock {
  get(key: string) {
    return config[key];
  }
}

describe("PublishedDataController", () => {
  let controller: PublishedDataV4Controller;
  let testingModule: TestingModule;
  let httpService: HttpServiceMock;
  let publishedDataService: PublishedDataServiceMock;
  let caslAbilityFactory: CaslAbilityFactoryMock;
  const defaultUrl: PublishedData = {
    doi: "10.9999/7d01b382-3198-48f8-af43-8aaa13be388a",
    _id: "",
    pid: "",
    title: "",
    abstract: "",
    datasetPids: [],
    createdBy: "",
    updatedBy: "",
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const customLandingPage: PublishedData = {
    ...defaultUrl,
    metadata: { landingPage: "custom-landingpage/" },
  };
  const customLandingPageWithProtocol: PublishedData = {
    ...defaultUrl,
    metadata: { landingPage: "https://custom-landingpage/" },
  };

  const createController = async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PublishedDataV4Controller],
      imports: [ConfigModule],
      providers: [
        { provide: AttachmentsService, useClass: AttachmentsServiceMock },
        { provide: DatasetsService, useClass: DatasetsServiceMock },
        { provide: DatasetsV4Controller, useClass: DatasetsControllerMock },
        { provide: HttpService, useClass: HttpServiceMock },
        { provide: ProposalsService, useClass: ProposalsServiceMock },
        { provide: PublishedDataService, useClass: PublishedDataServiceMock },
        { provide: CaslAbilityFactory, useClass: CaslAbilityFactoryMock },
        { provide: ConfigService, useClass: ConfigServiceMock },
        { provide: ValidatorService, useClass: ValidatorServiceMock },
      ],
    }).compile();

    testingModule = module;
    controller = await module.resolve<PublishedDataV4Controller>(
      PublishedDataV4Controller,
    );
    httpService = module.get(HttpService);
    publishedDataService = module.get(PublishedDataService);
    caslAbilityFactory = module.get(CaslAbilityFactory);
  };

  beforeEach(async () => {
    config = { ...defaultConfig };
    await createController();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("should be defined", () => {
    expect(controller).toBeDefined();
  });

  describe("list query compatibility", () => {
    type ListQuery = NonNullable<
      Parameters<PublishedDataV4Controller["findAll"]>[1]
    >;

    const parseQuery = (
      value: Record<string, string>,
      authenticated = true,
    ) => {
      let query = value as unknown as ListQuery;
      for (const pipe of V4_FILTER_PIPE) {
        query = pipe.transform(query) as ListQuery;
      }
      return new RegisteredFilterPipe({
        isAuthenticated: () => authenticated,
      } as Request).transform(query) as ListQuery;
    };

    it.each([
      ["defaults", {}, {}],
      [
        "legacy limits",
        { limits: '{"limit":5,"skip":2}' },
        { limit: 5, skip: 2 },
      ],
      [
        "nested limits",
        { filter: '{"limits":{"limit":7,"skip":3}}' },
        { limit: 7, skip: 3 },
      ],
      [
        "nested limits take precedence without merging",
        { filter: '{"limits":{"limit":7}}', limits: '{"limit":5,"skip":2}' },
        { limit: 7 },
      ],
    ])("preserves %s", async (_label, input, expected) => {
      await controller.findAll({} as Request, parseQuery(input));
      expect(publishedDataService.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ limits: expected }),
      );
    });

    it.each(["standalone", "nested"])(
      "prioritizes sort in %s pagination",
      async (location) => {
        const limits = {
          sort: { createdAt: "desc" as const },
          order: "title:asc",
        };
        const query = parseQuery(
          location === "nested"
            ? { filter: JSON.stringify({ limits }) }
            : { limits: JSON.stringify(limits) },
        );
        await controller.findAll({} as Request, query);
        expect(parseLimitFilters(query.filter.limits)).toEqual({
          limit: 100,
          skip: 0,
          sort: { createdAt: "desc" },
        });
      },
    );

    it("keeps default pagination", () => {
      expect(parseLimitFilters(undefined)).toEqual({
        limit: 100,
        skip: 0,
        sort: {},
      });
    });

    it.each([true, false])(
      "preserves conditions and visibility restrictions (authenticated: %s)",
      async (authenticated) => {
        caslAbilityFactory.publishedDataAccess.mockReturnValue({
          cannot: () => true,
        });
        const query = parseQuery(
          {
            filter: JSON.stringify({
              where: {
                status: "registered",
                createdAt: { gte: "2026-10-01T00:00:00.000Z" },
                "metadata.wf_02_data_files_public.value": { $ne: true },
              },
            }),
          },
          authenticated,
        );
        await controller.findAll({} as Request, query);
        expect(publishedDataService.findAll).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              status: "registered",
              createdAt: { $gte: new Date("2026-10-01T00:00:00.000Z") },
              "metadata.wf_02_data_files_public.value": { $ne: true },
              $or: expect.arrayContaining([
                { status: PublishedDataStatus.PUBLIC },
                { status: PublishedDataStatus.REGISTERED },
                { status: PublishedDataStatus.AMENDED },
              ]),
            }),
          }),
        );
      },
    );

    it("generates JSON query parameters in the OpenAPI document", async () => {
      const app = testingModule.createNestApplication();
      try {
        const document = SwaggerModule.createDocument(
          app,
          new DocumentBuilder().build(),
        );
        const parameters = document.paths["/publisheddata"].get?.parameters;
        for (const name of ["filter", "limits"]) {
          expect(parameters).toContainEqual(
            expect.objectContaining({
              name,
              in: "query",
              required: false,
              content: {
                "application/json": expect.objectContaining({
                  schema: expect.objectContaining({ type: "object" }),
                }),
              },
            }),
          );
        }
        expect(
          document.paths["/publisheddata/count"].get?.parameters,
        ).toContainEqual(
          expect.objectContaining({ name: "filter", required: false }),
        );
      } finally {
        await app.close();
      }
    });

    it("keeps filter and legacy limits optional in Swagger", () => {
      const parameters = Reflect.getMetadata(
        DECORATORS.API_PARAMETERS,
        PublishedDataV4Controller.prototype.findAll,
      ) as ParameterObject[];
      for (const name of ["filter", "limits"]) {
        expect(parameters).toContainEqual(
          expect.objectContaining({ name, required: false, type: String }),
        );
      }
    });
  });

  it("should default to public URL prefix if no 'landingPage' property is defined in the metadata", () => {
    expect(controller.doiRegistrationJSON(defaultUrl)).toHaveProperty(
      "data.attributes.url",
      `${new ConfigServiceMock().get("publicURLprefix")}${encodeURIComponent(defaultUrl.doi)}`,
    );
  });

  it("should use the 'landingPage' property if defined in the metadata", () => {
    expect(controller.doiRegistrationJSON(customLandingPage)).toHaveProperty(
      "data.attributes.url",
      `https://${customLandingPage.metadata!.landingPage}${encodeURIComponent(customLandingPage.doi)}`,
    );
  });

  it("should not double-prefix https:// when 'landingPage' already includes a protocol", () => {
    expect(
      controller.doiRegistrationJSON(customLandingPageWithProtocol),
    ).toHaveProperty(
      "data.attributes.url",
      `${customLandingPageWithProtocol.metadata!.landingPage}${encodeURIComponent(customLandingPageWithProtocol.doi)}`,
    );
  });

  it("should throw and log an error if neither 'landingPage' nor public URL prefix is set", async () => {
    config.publicURLprefix = undefined;
    await createController();
    const loggerSpy = jest.spyOn(Logger, "error").mockImplementation();

    expect(() => controller.doiRegistrationJSON(defaultUrl)).toThrow(
      HttpException,
    );
    expect(loggerSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        "neither metadata.landingPage nor PUBLIC_URL_PREFIX is set",
      ),
      expect.any(String),
    );
  });

  describe("register", () => {
    const request = { headers: {}, user: {} } as unknown as Request;
    const toRegister = () => ({
      ...defaultUrl,
      datasetPids: ["pid1"],
      status: PublishedDataStatus.PUBLIC,
    });

    beforeEach(() => {
      config.registerDoiUri = "https://api.datacite.test/dois";
      config.doiUsername = "user";
      config.doiPassword = "pass";
    });

    it("should log the DataCite error and throw FAILED_DEPENDENCY", async () => {
      publishedDataService.findOne.mockResolvedValue(toRegister());
      httpService.request.mockReturnValue(
        throwError(() => ({
          message: "Request failed with status code 422",
          response: {
            status: 422,
            data: {
              errors: [{ source: "url", title: "Can't be blank" }],
            },
            headers: {},
          },
          config: {},
        })),
      );
      const loggerSpy = jest.spyOn(Logger, "error").mockImplementation();
      jest.spyOn(Logger, "verbose").mockImplementation();

      const promise = controller.register(request, defaultUrl.doi);

      await expect(promise).rejects.toThrow(HttpException);
      await promise.catch((err: HttpException) => {
        expect(err.getStatus()).toBe(HttpStatus.FAILED_DEPENDENCY);
      });
      expect(loggerSpy).toHaveBeenCalledWith(
        `DataCite DOI registration failed for ${defaultUrl.doi}`,
        "PublishedDataController.register",
      );
      expect(publishedDataService.update).not.toHaveBeenCalled();
    });
  });
});
