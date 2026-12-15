import { ConfigService } from "@nestjs/config";
import { getModelToken } from "@nestjs/mongoose";
import { Test, TestingModule } from "@nestjs/testing";
import { Model } from "mongoose";
import { InitialDatasetsService } from "src/initial-datasets/initial-datasets.service";
import { LogbooksService } from "src/logbooks/logbooks.service";
import { DatasetsService } from "./datasets.service";
import { DatasetClass } from "./schemas/dataset.schema";
import { CaslAbilityFactory } from "src/casl/casl-ability.factory";
import { DatasetsAccessService } from "./datasets-access.service";
import { Request } from "express";
import { CreateDatasetDto } from "./dto/create-dataset.dto";
import { plainToInstance } from "class-transformer";
import { ProposalsService } from "src/proposals/proposals.service";
import { MetadataKeysService } from "src/metadata-keys/metadatakeys.service";
import { OpensearchService } from "src/opensearch/opensearch.service";
import { REQUEST } from "@nestjs/core";
import { NotFoundException, PreconditionFailedException } from "@nestjs/common";
import { Datablock } from "src/datablocks/schemas/datablock.schema";

class InitialDatasetsServiceMock {}

class LogbooksServiceMock {}

class CaslAbilityFactoryMock {}

class MetadataKeysServiceMock {
  insertManyFromSource = jest.fn().mockResolvedValue([]);
  replaceManyFromSource = jest.fn().mockResolvedValue(undefined);
}

class ProposalsServiceMock {
  incrementNumberOfDatasets = jest.fn().mockResolvedValue(undefined);
}

const mockDataset: DatasetClass = {
  _id: "testId",
  pid: "testPid",
  owner: "testOwner",
  ownerEmail: "testOwner@email.com",
  instrumentIds: ["testInstrumentId"],
  orcidOfOwner: "https://0000.0000.0000.0001",
  contactEmail: "testContact@email.com",
  sourceFolder: "/nfs/groups/beamlines/test/123456",
  sourceFolderHost: "https://fileserver.site.com",
  size: 1000000,
  packedSize: 1000000,
  numberOfFiles: 1,
  numberOfFilesArchived: 1,
  creationTime: new Date("2021-11-11T12:29:02.083Z"),
  type: "raw",
  validationStatus: "string",
  keywords: [],
  description: "Test dataset.",
  datasetName: "Test Dataset",
  classification: "string",
  license: "string",
  version: "string",
  isPublished: false,
  datasetlifecycle: {
    id: "testId",
    archivable: true,
    retrievable: false,
    publishable: true,
    dateOfDiskPurging: new Date("2031-11-11T12:29:02.083Z"),
    archiveRetentionTime: new Date("2031-11-11T12:29:02.083Z"),
    dateOfPublishing: new Date("2024-11-11T12:29:02.083Z"),
    publishedOn: new Date("2024-11-11T12:29:02.083Z"),
    isOnCentralDisk: true,
    archiveReturnMessage: {},
    retrieveReturnMessage: {},
    archiveStatusMessage: "string",
    retrieveStatusMessage: "string",
    exportedTo: "string",
    retrieveIntegrityCheck: false,
  },
  createdAt: new Date("2021-11-11T12:29:02.083Z"),
  updatedAt: new Date("2021-11-11T12:29:02.083Z"),
  techniques: [],
  principalInvestigators: ["testInvestigator"],
  endTime: new Date("2021-12-11T12:29:02.083Z"),
  creationLocation: "test",
  dataFormat: "Test Format",
  scientificMetadata: {},
  proposalIds: ["ABCDEF"],
  sampleIds: ["testSampleId"],
  accessGroups: [],
  createdBy: "test user",
  ownerGroup: "test",
  relationships: [],
  sharedWith: [],
  updatedBy: "test",
  instrumentGroup: "test",
  inputDatasets: [],
  usedSoftware: [],
  jobParameters: {},
  jobLogData: "",
  comment: "",
  dataQualityMetrics: 1,
};

const mockDatasetModel = function (data: DatasetClass) {
  const doc = {
    ...data,
    toObject: jest.fn().mockReturnValue(data),
  };
  return {
    ...doc,
    save: jest.fn().mockResolvedValue(doc),
  };
};
mockDatasetModel.collection = { name: "Dataset" };

describe("DatasetsService", () => {
  let service: DatasetsService;
  let model: Model<DatasetClass>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConfigService,
        {
          provide: getModelToken("DatasetClass"),
          useValue: mockDatasetModel,
        },
        DatasetsService,
        DatasetsAccessService,
        {
          provide: InitialDatasetsService,
          useClass: InitialDatasetsServiceMock,
        },
        { provide: LogbooksService, useClass: LogbooksServiceMock },
        { provide: OpensearchService, useValue: null },
        { provide: MetadataKeysService, useClass: MetadataKeysServiceMock },
        { provide: CaslAbilityFactory, useClass: CaslAbilityFactoryMock },
        { provide: ProposalsService, useClass: ProposalsServiceMock },
        { provide: REQUEST, useValue: { user: { username: "tester" } } },
      ],
    }).compile();

    service = await module.resolve<DatasetsService>(DatasetsService);
    model = module.get<Model<DatasetClass>>(getModelToken("DatasetClass"));
  });

  it.each([undefined, 0, 1000])(
    "passes count cap %s to MongoDB",
    async (limit) => {
      const where = { isPublished: true };
      const exec = jest.fn().mockResolvedValue(42);
      model.countDocuments = jest.fn().mockReturnValue({ exec });
      expect(await service.count({ where }, limit)).toEqual({ count: 42 });
      expect(model.countDocuments).toHaveBeenCalledWith(
        where,
        limit === undefined || limit === 0 ? {} : { limit },
      );
    },
  );

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("should encode scientific metadata keys when creating a dataset", async () => {
    const metadata = {
      "Type of.Cleaning": { type: "string", value: "Vacuum Fire", unit: "" },
      "already%20encoded": {
        type: "string",
        value: "Already Encoded",
        unit: "",
      },
    };

    const dtoData = { ...mockDataset, scientificMetadata: metadata };

    const dto = plainToInstance(CreateDatasetDto, dtoData);

    (service as unknown as { request: Request }).request = {
      user: { username: "tester" },
      route: { path: "/datasets" },
    } as unknown as Request;

    const result = await service.create(dto);

    const scientificMetadata = result.scientificMetadata as Record<
      string,
      unknown
    >;

    expect(scientificMetadata).toHaveProperty("Type%20of%2ECleaning");
    expect(scientificMetadata).toHaveProperty("already%20encoded");
    expect(
      (scientificMetadata["Type%20of%2ECleaning"] as { value: unknown }).value,
    ).toBe("Vacuum Fire");
    expect(
      (scientificMetadata["already%20encoded"] as { value: unknown }).value,
    ).toBe("Already Encoded");
  });

  it("should throw NotFoundException if no document is found", async () => {
    const updateDto = { datasetName: "Updated Name" };
    model.findOne = jest
      .fn()
      .mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });
    await expect(
      service.findByIdAndUpdate("testId", updateDto),
    ).rejects.toThrow(NotFoundException);
  });

  it("should throw PreconditionedFailed if no patched dataset is returned (indicating a concurrent modification)", async () => {
    const updateDto = { datasetName: "Updated Name" };
    const unmodifiedSince = new Date("2021-11-11T12:29:02.083Z");
    model.findOne = jest
      .fn()
      .mockReturnValue({ exec: jest.fn().mockResolvedValue(mockDataset) });
    model.findOneAndUpdate = jest
      .fn()
      .mockReturnValue({ exec: jest.fn().mockReturnValue(null) });
    await expect(
      service.findByIdAndUpdate("testId", updateDto, unmodifiedSince),
    ).rejects.toThrow(PreconditionFailedException);
  });

  describe("updateDatasetSizeAndFiles", () => {
    beforeEach(() => {
      model.updateOne = jest
        .fn()
        .mockReturnValue({ exec: jest.fn().mockResolvedValue(undefined) });
    });

    it("should $inc by the delta between the old and new document", async () => {
      const oldDocument = {
        packedSize: 800,
        dataFileList: [],
      } as unknown as Datablock;
      const newDocument = {
        packedSize: 1000,
        dataFileList: [{}],
      } as unknown as Datablock;

      await service.updateDatasetSizeAndFiles(
        "testPid",
        { size: "packedSize", numberOfFiles: "numberOfFilesArchived" },
        newDocument,
        oldDocument,
      );

      expect(model.updateOne).toHaveBeenCalledWith(
        { _id: "testPid" },
        { $inc: { packedSize: 200, numberOfFilesArchived: 1 } },
      );
    });

    it("should treat a missing old document as zero, e.g. on create", async () => {
      const newDocument = {
        packedSize: 1000,
        dataFileList: [{}, {}],
      } as unknown as Datablock;

      await service.updateDatasetSizeAndFiles(
        "testPid",
        { size: "packedSize", numberOfFiles: "numberOfFilesArchived" },
        newDocument,
      );

      expect(model.updateOne).toHaveBeenCalledWith(
        { _id: "testPid" },
        { $inc: { packedSize: 1000, numberOfFilesArchived: 2 } },
      );
    });

    it("should treat a missing new document as zero, e.g. on remove", async () => {
      const oldDocument = {
        packedSize: 1000,
        dataFileList: [{}, {}],
      } as unknown as Datablock;

      await service.updateDatasetSizeAndFiles(
        "testPid",
        { size: "packedSize", numberOfFiles: "numberOfFilesArchived" },
        undefined,
        oldDocument,
      );

      expect(model.updateOne).toHaveBeenCalledWith(
        { _id: "testPid" },
        { $inc: { packedSize: -1000, numberOfFilesArchived: -2 } },
      );
    });
  });

  describe("OpenSearch text search", () => {
    let search: jest.Mock;

    beforeEach(() => {
      search = jest.fn().mockResolvedValue({ totalCount: 1, hits: ["pid1"] });
      Object.assign(service as unknown as Record<string, unknown>, {
        isOsEnabled: true,
        osDefaultIndex: "dataset",
        opensearchService: {
          connected: () => true,
          isPopulated: async () => true,
          search,
        },
      });
    });

    it("should search published datasets and the user's groups for non-admins", async () => {
      const where = await service.applyOpensearchText(
        { $text: { $search: "water" } },
        ["group1"],
      );

      expect(search).toHaveBeenCalledWith({
        filter: { text: "water", isPublished: true, userGroups: ["group1"] },
        index: "dataset",
      });
      expect(where).toEqual({ $and: [{ pid: { $in: ["pid1"] } }] });
    });

    it("should search only published datasets when the filter asks for them", async () => {
      await service.applyOpensearchText({
        $text: { $search: "water" },
        isPublished: true,
      });

      expect(search).toHaveBeenCalledWith({
        filter: { text: "water", isPublished: true, userGroups: undefined },
        index: "dataset",
      });
    });

    it("should search all datasets for admins", async () => {
      await service.applyOpensearchText({ $text: { $search: "water" } });

      expect(search).toHaveBeenCalledWith({
        filter: { text: "water", isPublished: false, userGroups: undefined },
        index: "dataset",
      });
    });

    it("should keep the MongoDB text filter when the text is only whitespace", async () => {
      const where = { $text: { $search: "   " } };

      await expect(service.applyOpensearchText(where)).resolves.toEqual(where);
      expect(search).not.toHaveBeenCalled();
    });

    it("should keep the MongoDB text filter when OpenSearch fails", async () => {
      search.mockRejectedValue(new Error("connection refused"));
      const where = { $text: { $search: "water" } };

      await expect(
        service.applyOpensearchText(where, ["group1"]),
      ).resolves.toEqual(where);
    });

    it("should keep the MongoDB text filter when OpenSearch is unreachable", async () => {
      (
        service as unknown as {
          opensearchService: { isPopulated: () => Promise<boolean> };
        }
      ).opensearchService.isPopulated = () =>
        Promise.reject(new Error("Connection Error"));
      const where = { $text: { $search: "water" } };

      await expect(
        service.applyOpensearchText(where, ["group1"]),
      ).resolves.toEqual(where);
      expect(search).not.toHaveBeenCalled();
    });

    it("should fall back to the MongoDB facet when OpenSearch fails", async () => {
      search.mockRejectedValue(new Error("connection refused"));
      const fullFacet = jest
        .spyOn(service, "fullFacet")
        .mockResolvedValue([{ all: [] }]);
      const filters = { fields: { text: "water" }, facets: [] };

      await expect(service.opensearchFacet(filters)).resolves.toEqual([
        { all: [] },
      ]);
      expect(fullFacet).toHaveBeenCalledWith(filters);
    });
  });
});
