"use strict";
const utils = require("./LoginUtils");
const { TestData } = require("./TestData");
const { v4: uuidv4 } = require("uuid");

let accessTokenAdminIngestor = null,
  accessTokenArchiveManager = null,
  accessTokenUser1 = null,
  accessTokenUser2 = null,
  pid = null,
  minPid = null,
  explicitPid = null,
  datasetScientificPid = null;

describe("2400: CustomDataset: Custom Type Datasets", () => {
  before(async () => {
    db.collection("Dataset").deleteMany({});
    accessTokenAdminIngestor = await utils.getToken(appUrl, {
      username: "adminIngestor",
      password: TestData.Accounts["adminIngestor"]["password"],
    });

    accessTokenUser1 = await utils.getToken(appUrl, {
      username: "user1",
      password: TestData.Accounts["user1"]["password"],
    });

    accessTokenUser2 = await utils.getToken(appUrl, {
      username: "user2",
      password: TestData.Accounts["user2"]["password"],
    });

    accessTokenArchiveManager = await utils.getToken(appUrl, {
      username: "archiveManager",
      password: TestData.Accounts["archiveManager"]["password"],
    });
  });

  async function deleteDataset(item) {
    const response = await request(appUrl)
      .delete("/api/v3/datasets/" + encodeURIComponent(item.pid))
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenArchiveManager}` })
      .expect(TestData.SuccessfulDeleteStatusCode);

    return response;
  }

  async function processArray(array) {
    for (const item of array) {
      await deleteDataset(item);
    }
  }

  // check if dataset is valid
  it("0100: check if valid custom dataset is valid", async () => {
    return request(appUrl)
      .post("/api/v3/Datasets/isValid")
      .send(TestData.CustomDatasetCorrect)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.EntryValidStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.have.property("valid").and.equal(true);
      });
  });

  it("0110: adds a new minimal custom dataset", async () => {
    return request(appUrl)
      .post("/api/v3/Datasets")
      .send(TestData.CustomDatasetCorrectMin)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.EntryCreatedStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.have.property("owner").and.be.string;
        res.body.should.have.property("type").and.equal("custom");
        res.body.should.have.property("pid").and.be.string;
        minPid = res.body["pid"];
      });
  });

  it("0120: adds a new custom dataset", async () => {
    return request(appUrl)
      .post("/api/v3/Datasets")
      .send(TestData.CustomDatasetCorrect)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.EntryCreatedStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.have
          .property("owner")
          .and.be.equal(TestData.CustomDatasetCorrect.owner);
        res.body.should.have.property("type").and.be.equal("custom");
        res.body.should.have.property("pid").and.be.string;
        res.body.should.have.property("proposalId").and.be.string;
        res.body.should.have.property("sampleId").and.be.string;
        res.body.should.have.property("instrumentId").and.be.string;
        pid = res.body["pid"];
      });
  });

  it("0130: should be able to add new custom dataset with explicit pid", async () => {
    const customDatasetWithExplicitPID = {
      ...TestData.CustomDatasetCorrect,
      pid: TestData.PidPrefix + "/" + uuidv4(),
    };
    return request(appUrl)
      .post("/api/v3/Datasets")
      .send(customDatasetWithExplicitPID)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.EntryCreatedStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.have
          .property("owner")
          .and.be.equal(customDatasetWithExplicitPID.owner);
        res.body.should.have.property("type").and.be.equal("custom");
        res.body.should.have
          .property("pid")
          .and.be.equal(customDatasetWithExplicitPID.pid);
        pid = res.body["pid"];
      });
  });

  it("0135: should not be able to add new custom dataset with user that is not in create dataset list", async () => {
    const customDatasetWithExplicitPID = {
      ...TestData.CustomDatasetCorrect,
      pid: TestData.PidPrefix + "/" + uuidv4(),
    };

    return request(appUrl)
      .post("/api/v3/Datasets")
      .send(customDatasetWithExplicitPID)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenUser1}` })
      .expect(TestData.CreationForbiddenStatusCode)
      .expect("Content-Type", /json/);
  });

  it("0140: should not be able to add new custom dataset with group that is not part of allowed groups", async () => {
    const customDatasetWithExplicitPID = {
      ...TestData.CustomDatasetCorrect,
      pid: TestData.PidPrefix + "/" + uuidv4(),
      ownerGroup: "group1",
    };
    return request(appUrl)
      .post("/api/v3/Datasets")
      .send(customDatasetWithExplicitPID)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenUser2}` })
      .expect(TestData.CreationForbiddenStatusCode)
      .expect("Content-Type", /json/);
  });

  it("0145: should not be able to add new custom dataset with correct group but explicit PID that does not pass validation", async () => {
    const customDatasetWithExplicitPID = {
      ...TestData.CustomDatasetCorrect,
      ownerGroup: "group2",
      pid: "strange-pid",
    };
    return request(appUrl)
      .post("/api/v3/Datasets")
      .send(customDatasetWithExplicitPID)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenUser2}` })
      .expect(TestData.BadRequestStatusCode)
      .expect("Content-Type", /json/);
  });

  it("0150: should be able to add new custom dataset with group that is part of allowed groups and correct explicit PID", async () => {
    const customDatasetWithExplicitPID = {
      ...TestData.CustomDatasetCorrect,
      ownerGroup: "group2",
      pid: TestData.PidPrefix + "/" + uuidv4(),
    };
    return request(appUrl)
      .post("/api/v3/Datasets")
      .send(customDatasetWithExplicitPID)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenUser2}` })
      .expect(TestData.EntryCreatedStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.have.property("owner").and.be.string;
        res.body.should.have.property("type").and.equal("custom");
        res.body.should.have
          .property("pid")
          .and.equal(customDatasetWithExplicitPID.pid);
        explicitPid = res.body["pid"];
      });
  });

  // check if dataset is valid
  it("0160: check if invalid custom dataset is valid", async () => {
    return request(appUrl)
      .post("/api/v3/Datasets/isValid")
      .send(TestData.CustomDatasetWrongData)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.EntryValidStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.have.property("valid").and.equal(false);
        res.body.should.have
          .property("error")
          .and.equal("datasetName must be a string");
      });
  });

  it("0165: check if custom dataset with undefined type is valid", async () => {
    return request(appUrl)
      .post("/api/v3/Datasets/isValid")
      .send(TestData.CustomDatasetWrongType)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.EntryValidStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.have.property("valid").and.equal(false);
      });
  });

  it("0170: tries to add an incomplete custom dataset", async () => {
    return request(appUrl)
      .post("/api/v3/Datasets")
      .send(TestData.CustomDatasetIncompleteData)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.BadRequestStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.statusCode.should.not.be.equal(200);
      });
  });

  it("0175: should not be able to add a dataset with a type not supported in datasetTypes.json", async () => {
    const customDatasetWithUnsupportedType = {
      ...TestData.CustomDatasetCorrect,
      pid: TestData.PidPrefix + "/" + uuidv4(),
      type: "unsupportedType",
    };
    return request(appUrl)
      .post("/api/v3/Datasets")
      .send(customDatasetWithUnsupportedType)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.BadRequestStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.have
          .property("message")
          .and.equal("Invalid dataset type!");
      });
  });

  it("0176: should be able to update a custom dataset without providing its type", async () => {
    const createRes = await request(appUrl)
      .post("/api/v3/Datasets")
      .send({
        ...TestData.CustomDatasetCorrect,
        pid: TestData.PidPrefix + "/" + uuidv4(),
      })
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.EntryCreatedStatusCode);

    const createdPid = createRes.body.pid;

    await request(appUrl)
      .patch(`/api/v3/Datasets/${encodeURIComponent(createdPid)}`)
      .send({ datasetName: "Updated without type field" })
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.SuccessfulPatchStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.have
          .property("datasetName")
          .and.equal("Updated without type field");
      });

    await request(appUrl)
      .delete("/api/v3/Datasets/" + encodeURIComponent(createdPid))
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenArchiveManager}` })
      .expect(TestData.SuccessfulDeleteStatusCode);
  });

  it("0177: should be able to add a raw dataset even though datasetTypes.json only lists custom types", async () => {
    const rawDataset = {
      ...TestData.RawCorrectMin,
      pid: TestData.PidPrefix + "/" + uuidv4(),
    };

    return request(appUrl)
      .post("/api/v3/Datasets")
      .send(rawDataset)
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.EntryCreatedStatusCode)
      .expect("Content-Type", /json/)
      .then(async (res) => {
        res.body.should.have.property("type").and.equal("raw");
        res.body.should.have.property("pid").and.equal(rawDataset.pid);

        await request(appUrl)
          .delete("/api/v3/Datasets/" + encodeURIComponent(res.body.pid))
          .set("Accept", "application/json")
          .set({ Authorization: `Bearer ${accessTokenArchiveManager}` })
          .expect(TestData.SuccessfulDeleteStatusCode);
      });
  });

  it("0178: should not be able to patch a dataset's type", async () => {
    const createRes = await request(appUrl)
      .post("/api/v3/Datasets")
      .send({
        ...TestData.CustomDatasetCorrect,
        pid: TestData.PidPrefix + "/" + uuidv4(),
      })
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.EntryCreatedStatusCode);

    const createdPid = createRes.body.pid;

    await request(appUrl)
      .patch(`/api/v3/Datasets/${encodeURIComponent(createdPid)}`)
      .send({ type: "custom" })
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.BadRequestStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.have.property("message").and.match(/should not exist/);
      });

    await request(appUrl)
      .delete("/api/v3/Datasets/" + encodeURIComponent(createdPid))
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenArchiveManager}` })
      .expect(TestData.SuccessfulDeleteStatusCode);
  });

  it("0180: should fetch several custom datasets", async () => {
    const filter = {
      where: {
        type: "custom",
      },
      limit: 2,
    };

    return request(appUrl)
      .get(
        `/api/v3/Datasets?filter=${encodeURIComponent(JSON.stringify(filter))}`,
      )
      .query(JSON.stringify(filter))
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.SuccessfulGetStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.be.instanceof(Array);
      });
  });

  it("0190: should fetch this custom dataset", async () => {
    const filter = {
      where: {
        pid: pid,
      },
    };

    return request(appUrl)
      .get(
        `/api/v3/datasets/findOne?filter=${encodeURIComponent(
          JSON.stringify(filter),
        )}`,
      )
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.SuccessfulGetStatusCode)
      .then((res) => {
        res.body.should.have.property("pid").and.equal(pid);
      });
  });

  it("0200: should fetch all custom datasets", async () => {
    const filter = {
      where: {
        type: "custom",
      },
    };

    return request(appUrl)
      .get(
        "/api/v3/Datasets?filter=" + encodeURIComponent(JSON.stringify(filter)),
      )
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.SuccessfulGetStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.be.instanceof(Array);
      });
  });

  it("0210: should contain an array of facets", async () => {
    const filter = {
      where: {
        type: "custom",
      },
    };

    return request(appUrl)
      .get(
        "/api/v3/Datasets?filter=" + encodeURIComponent(JSON.stringify(filter)),
      )
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.SuccessfulGetStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        res.body.should.be.an("array");
      });
  });

  it("0220: should delete a custom dataset", async () => {
    return request(appUrl)
      .delete("/api/v3/Datasets/" + encodeURIComponent(pid))
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenArchiveManager}` })
      .expect(TestData.SuccessfulDeleteStatusCode)
      .expect("Content-Type", /json/);
  });

  it("0230: should delete a minimal custom dataset", async () => {
    return request(appUrl)
      .delete("/api/v3/Datasets/" + encodeURIComponent(minPid))
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenArchiveManager}` })
      .expect(TestData.SuccessfulDeleteStatusCode)
      .expect("Content-Type", /json/);
  });

  it("0240: should delete a custom dataset with explicit PID", async () => {
    return request(appUrl)
      .delete("/api/v3/Datasets/" + encodeURIComponent(explicitPid))
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenArchiveManager}` })
      .expect(TestData.SuccessfulDeleteStatusCode)
      .expect("Content-Type", /json/);
  });

  it("0250: delete all dataset as archivemanager", async () => {
    return await request(appUrl)
      .get("/api/v3/datasets")
      .set("Accept", "application/json")
      .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
      .expect(TestData.SuccessfulDeleteStatusCode)
      .expect("Content-Type", /json/)
      .then((res) => {
        return processArray(res.body);
      });
  });

  describe("Datasets v3 scientificMetadata validation", () => {
    let RawCorrectMinScientific = {
      ...TestData.RawCorrectMin,
      scientificMetadata: {
        title: "Test Scientific Metadata",
        description: "This is a test scientific metadata field.",
      },
    };

    it("0800: adds a new minimal raw dataset with scientificMetadata and no scientificMetadataSchema", async () => {
      return request(appUrl)
        .post("/api/v3/datasets")
        .send(RawCorrectMinScientific)
        .auth(accessTokenAdminIngestor, { type: "bearer" })
        .expect(TestData.EntryCreatedStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => {
          res.body.should.have
            .property("owner")
            .and.be.string(RawCorrectMinScientific.owner);
          res.body.should.have.property("type").and.equal("raw");
          res.body.should.have.property("pid").and.be.a("string");
          res.body.should.have
            .property("scientificMetadata")
            .that.deep.equals(RawCorrectMinScientific.scientificMetadata);
          res.body.should.not.have.property("scientificMetadataSchema");
          res.body.should.not.have.property("scientificMetadataValid");
        });
    });

    it("0801: adds a new minimal raw dataset with valid scientificMetadataSchema url and invalid scientificMetadata", async () => {
      RawCorrectMinScientific = {
        ...TestData.RawCorrectMin,
        scientificMetadata: {
          title: false,
        },
        scientificMetadataSchema: "https://json-schema.org/draft-07/schema",
      };

      return request(appUrl)
        .post("/api/v3/datasets")
        .send(RawCorrectMinScientific)
        .auth(accessTokenAdminIngestor, { type: "bearer" })
        .expect(TestData.EntryCreatedStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => {
          res.body.should.have
            .property("owner")
            .and.be.string(RawCorrectMinScientific.owner);
          res.body.should.have.property("type").and.equal("raw");
          res.body.should.have.property("pid").and.be.a("string");
          res.body.should.have
            .property("scientificMetadata")
            .that.deep.equals(RawCorrectMinScientific.scientificMetadata);
          res.body.should.have
            .property("scientificMetadataSchema")
            .and.equal(RawCorrectMinScientific.scientificMetadataSchema);
          res.body.should.have
            .property("scientificMetadataValid")
            .and.be.equal(false);
        });
    });

    it("0802: adds a new minimal raw dataset with valid scientificMetadataSchema url and valid scientificMetadata", async () => {
      RawCorrectMinScientific = {
        ...TestData.RawCorrectMin,
        scientificMetadata: {
          title: "Test Scientific Metadata",
          description: "This is a test scientific metadata field.",
        },
        scientificMetadataSchema: "https://json-schema.org/draft-07/schema",
      };

      return request(appUrl)
        .post("/api/v3/datasets")
        .send(RawCorrectMinScientific)
        .auth(accessTokenAdminIngestor, { type: "bearer" })
        .expect(TestData.EntryCreatedStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => {
          res.body.should.have
            .property("owner")
            .and.be.string(RawCorrectMinScientific.owner);
          res.body.should.have.property("type").and.equal("raw");
          res.body.should.have.property("pid").and.be.a("string");
          res.body.should.have
            .property("scientificMetadata")
            .that.deep.equals(RawCorrectMinScientific.scientificMetadata);
          res.body.should.have
            .property("scientificMetadataSchema")
            .and.equal(RawCorrectMinScientific.scientificMetadataSchema);
          res.body.should.have
            .property("scientificMetadataValid")
            .and.be.equal(true);
          datasetScientificPid = res.body.pid;
        });
    });

    it("0803: partially updates the dataset without editing scientificMetadata and scientificMetadataSchema", () => {
      const updateDto = {
        datasetName: "Updated dataset name 1",
      };

      return request(appUrl)
        .patch(`/api/v3/datasets/${encodeURIComponent(datasetScientificPid)}`)
        .send(updateDto)
        .auth(accessTokenAdminIngestor, { type: "bearer" })
        .expect(TestData.SuccessfulPatchStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => {
          res.body.should.have.property("pid");
          res.body.should.have
            .property("datasetName")
            .and.be.equal(updateDto.datasetName);
          res.body.should.have
            .property("scientificMetadata")
            .that.deep.equals(RawCorrectMinScientific.scientificMetadata);
          res.body.should.have
            .property("scientificMetadataSchema")
            .and.equal(RawCorrectMinScientific.scientificMetadataSchema);
          res.body.should.have
            .property("scientificMetadataValid")
            .and.be.equal(true);
        });
    });

    it("0804: partially updates the dataset with a new invalid scientificMetadata", () => {
      const updateDto = {
        scientificMetadata: {
          title: "Test Scientific Metadata",
          description: false,
        },
      };

      return request(appUrl)
        .patch(`/api/v3/datasets/${encodeURIComponent(datasetScientificPid)}`)
        .send(updateDto)
        .auth(accessTokenAdminIngestor, { type: "bearer" })
        .expect(TestData.SuccessfulPatchStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => {
          res.body.should.have.property("pid");
          res.body.should.have
            .property("scientificMetadata")
            .that.deep.equals(updateDto.scientificMetadata);
          res.body.should.have
            .property("scientificMetadataSchema")
            .and.equal(RawCorrectMinScientific.scientificMetadataSchema);
          res.body.should.have
            .property("scientificMetadataValid")
            .and.be.equal(false);
        });
    });

    it("0805: updates the dataset without providing scientificMetadata and scientificMetadataSchema", () => {
      const { type, ...updateDto } = {
        ...TestData.RawCorrectMin,
        datasetName: "Updated dataset name 2",
      };

      return request(appUrl)
        .put(`/api/v3/datasets/${encodeURIComponent(datasetScientificPid)}`)
        .send(updateDto)
        .auth(accessTokenAdminIngestor, { type: "bearer" })
        .expect(TestData.SuccessfulPatchStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => {
          res.body.should.have.property("pid");
          res.body.should.have
            .property("scientificMetadata")
            .that.deep.equals({});
          res.body.should.not.have.property("scientificMetadataSchema");
          res.body.should.not.have.property("scientificMetadataValid");
        });
    });

    it("0806: adds a new minimal raw dataset with invalid scientificMetadataSchema url", async () => {
      RawCorrectMinScientific = {
        ...TestData.RawCorrectMin,
        scientificMetadata: {
          title: "Test Scientific Metadata",
          description: "This is a test scientific metadata field.",
        },
        scientificMetadataSchema:
          "https://json-schema.org/draft-07/schema/invalid",
      };

      return request(appUrl)
        .post("/api/v3/datasets")
        .send(RawCorrectMinScientific)
        .auth(accessTokenAdminIngestor, { type: "bearer" })
        .expect(TestData.EntryCreatedStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => {
          res.body.should.have.property("pid");
          res.body.should.have
            .property("scientificMetadata")
            .that.deep.equals(RawCorrectMinScientific.scientificMetadata);
          res.body.should.have
            .property("scientificMetadataSchema")
            .and.equal(RawCorrectMinScientific.scientificMetadataSchema);
          res.body.should.have
            .property("scientificMetadataValid")
            .and.be.equal(false);
        });
    });

    it("0807: adds a new minimal raw dataset with invalid scientificMetadataSchema", async () => {
      RawCorrectMinScientific = {
        ...TestData.RawCorrectMin,
        scientificMetadata: {
          title: "Test Scientific Metadata",
          description: "This is a test scientific metadata field.",
        },
        scientificMetadataSchema: "https://www.scicatproject.org/",
      };

      return request(appUrl)
        .post("/api/v3/datasets")
        .send(RawCorrectMinScientific)
        .auth(accessTokenAdminIngestor, { type: "bearer" })
        .expect(TestData.EntryCreatedStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => {
          res.body.should.have.property("pid");
          res.body.should.have
            .property("scientificMetadata")
            .that.deep.equals(RawCorrectMinScientific.scientificMetadata);
          res.body.should.have
            .property("scientificMetadataSchema")
            .and.equal(RawCorrectMinScientific.scientificMetadataSchema);
          res.body.should.have
            .property("scientificMetadataValid")
            .and.be.equal(false);
        });
    });
  });

  describe("Datasets custom dataset size fields are maintained from (orig)datablocks only", () => {
    let sizeFieldsPid = null;
    const origDatablock = TestData.OrigDataBlockCorrect1;
    const datablock = {
      ...TestData.DataBlockCorrect,
      archiveId: Math.random().toString(36).slice(2),
    };
    const sizeFieldsFromBlocks = {
      size: origDatablock.size,
      numberOfFiles: origDatablock.dataFileList.length,
      packedSize: datablock.packedSize,
      numberOfFilesArchived: datablock.dataFileList.length,
    };
    const sizeFieldsSentByClient = {
      size: 12345,
      numberOfFiles: 6,
      packedSize: 6789,
      numberOfFilesArchived: 3,
    };
    const shouldHaveSizeFields = (body, values) =>
      Object.entries(values).forEach(([field, value]) =>
        body.should.have.property(field).and.equal(value),
      );

    it("0895: adds a new custom dataset without size, packedSize, numberOfFiles or numberOfFilesArchived and defaults them to 0", async () => {
      const { size, numberOfFiles, ...customDatasetWithoutSizeFields } =
        TestData.CustomDatasetCorrect;

      return request(appUrl)
        .post("/api/v3/Datasets")
        .send(customDatasetWithoutSizeFields)
        .set("Accept", "application/json")
        .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
        .expect(TestData.EntryCreatedStatusCode)
        .expect("Content-Type", /json/)
        .then(async (res) => {
          res.body.should.have.property("pid").and.be.a("string");
          res.body.should.have.property("size").and.equal(0);
          res.body.should.have.property("packedSize").and.equal(0);
          res.body.should.have.property("numberOfFiles").and.equal(0);
          res.body.should.have.property("numberOfFilesArchived").and.equal(0);

          await request(appUrl)
            .delete("/api/v3/Datasets/" + encodeURIComponent(res.body.pid))
            .set("Accept", "application/json")
            .set({ Authorization: `Bearer ${accessTokenArchiveManager}` })
            .expect(TestData.SuccessfulDeleteStatusCode);
        });
    });

    it("0900: ignores size, packedSize, numberOfFiles and numberOfFilesArchived sent when creating a dataset", async () => {
      return request(appUrl)
        .post("/api/v3/Datasets")
        .send({ ...TestData.CustomDatasetCorrect, ...sizeFieldsSentByClient })
        .set("Accept", "application/json")
        .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
        .expect(TestData.EntryCreatedStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => {
          res.body.should.have.property("pid").and.be.a("string");
          shouldHaveSizeFields(res.body, {
            size: 0,
            numberOfFiles: 0,
            packedSize: 0,
            numberOfFilesArchived: 0,
          });
          sizeFieldsPid = res.body["pid"];
        });
    });

    it("0905: adds an origdatablock and a datablock to the dataset", async () => {
      await request(appUrl)
        .post(
          `/api/v3/datasets/${encodeURIComponent(sizeFieldsPid)}/origdatablocks`,
        )
        .send(origDatablock)
        .set("Accept", "application/json")
        .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
        .expect(TestData.EntryCreatedStatusCode);

      return request(appUrl)
        .post(
          `/api/v3/datasets/${encodeURIComponent(sizeFieldsPid)}/datablocks`,
        )
        .send(datablock)
        .set("Accept", "application/json")
        .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
        .expect(TestData.EntryCreatedStatusCode);
    });

    it("0910: sets size, numberOfFiles, packedSize and numberOfFilesArchived from the blocks", async () => {
      return request(appUrl)
        .get(`/api/v3/Datasets/${encodeURIComponent(sizeFieldsPid)}`)
        .set("Accept", "application/json")
        .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
        .expect(TestData.SuccessfulGetStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => shouldHaveSizeFields(res.body, sizeFieldsFromBlocks));
    });

    it("0915: ignores size fields sent with a v3 PATCH", async () => {
      return request(appUrl)
        .patch(`/api/v3/Datasets/${encodeURIComponent(sizeFieldsPid)}`)
        .send(sizeFieldsSentByClient)
        .set("Accept", "application/json")
        .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
        .expect(TestData.SuccessfulPatchStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => shouldHaveSizeFields(res.body, sizeFieldsFromBlocks));
    });

    it("0920: preserves size fields when patching an unrelated field", async () => {
      return request(appUrl)
        .patch(`/api/v3/Datasets/${encodeURIComponent(sizeFieldsPid)}`)
        .send({ datasetName: "Updated custom dataset name" })
        .set("Accept", "application/json")
        .set({ Authorization: `Bearer ${accessTokenAdminIngestor}` })
        .expect(TestData.SuccessfulPatchStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => {
          res.body.should.have
            .property("datasetName")
            .and.equal("Updated custom dataset name");
          shouldHaveSizeFields(res.body, sizeFieldsFromBlocks);
        });
    });

    it("0922: ignores size fields sent with a v4 PATCH", async () => {
      return request(appUrl)
        .patch(`/api/v4/datasets/${encodeURIComponent(sizeFieldsPid)}`)
        .send(sizeFieldsSentByClient)
        .auth(accessTokenAdminIngestor, { type: "bearer" })
        .expect(TestData.SuccessfulPatchStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => shouldHaveSizeFields(res.body, sizeFieldsFromBlocks));
    });

    it("0924: ignores size fields sent with a v4 JSON merge patch", async () => {
      return request(appUrl)
        .patch(`/api/v4/datasets/${encodeURIComponent(sizeFieldsPid)}`)
        .set("Content-Type", "application/merge-patch+json")
        .send(JSON.stringify(sizeFieldsSentByClient))
        .auth(accessTokenAdminIngestor, { type: "bearer" })
        .expect(TestData.SuccessfulPatchStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => shouldHaveSizeFields(res.body, sizeFieldsFromBlocks));
    });

    it("0926: keeps the size fields when replacing the dataset with a v4 PUT", async () => {
      const { type, ...replacement } = TestData.CustomDatasetCorrect;

      return request(appUrl)
        .put(`/api/v4/datasets/${encodeURIComponent(sizeFieldsPid)}`)
        .send({ ...replacement, ...sizeFieldsSentByClient })
        .auth(accessTokenAdminIngestor, { type: "bearer" })
        .expect(TestData.SuccessfulPatchStatusCode)
        .expect("Content-Type", /json/)
        .then((res) => shouldHaveSizeFields(res.body, sizeFieldsFromBlocks));
    });

    it("0930: should delete the size fields test dataset", async () => {
      return request(appUrl)
        .delete("/api/v3/Datasets/" + encodeURIComponent(sizeFieldsPid))
        .set("Accept", "application/json")
        .set({ Authorization: `Bearer ${accessTokenArchiveManager}` })
        .expect(TestData.SuccessfulDeleteStatusCode)
        .expect("Content-Type", /json/);
    });
  });
});
