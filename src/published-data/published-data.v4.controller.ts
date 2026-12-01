import { HttpService } from "@nestjs/axios";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { Request } from "express";
import { cloneDeep } from "lodash";
import { FilterQuery, QueryOptions } from "mongoose";
import { firstValueFrom } from "rxjs";
import { AttachmentsService } from "src/attachments/attachments.service";
import { AllowAny } from "src/auth/decorators/allow-any.decorator";
import { JWTUser } from "src/auth/interfaces/jwt-user.interface";
import { Action } from "src/casl/action.enum";
import { AppAbility, CaslAbilityFactory } from "src/casl/casl-ability.factory";
import { CheckPolicies } from "src/casl/decorators/check-policies.decorator";
import { AuthenticatedPoliciesGuard } from "src/casl/guards/auth-check.guard";
import { PoliciesGuard } from "src/casl/guards/policies.guard";
import { ILimitsFilter } from "src/common/interfaces/common.interface";
import { handleAxiosRequestError } from "src/common/utils";
import { DatasetsService } from "src/datasets/datasets.service";
import { DatasetsV4Controller } from "src/datasets/datasets.v4.controller";
import { DatasetClass } from "src/datasets/schemas/dataset.schema";
import { ProposalsService } from "src/proposals/proposals.service";
import { CreatePublishedDataV4Dto } from "./dto/create-published-data.v4.dto";
import {
  PartialUpdatePublishedDataV4Dto,
  UpdatePublishedDataV4Dto,
} from "./dto/update-published-data.v4.dto";
import {
  FormPopulateData,
  ICount,
  IPublishedDataFilters,
  IRegister,
  PublishedDataStatus,
} from "./interfaces/published-data.interface";
import { V4_FILTER_PIPE } from "./pipes/filter.pipe";
import { RegisteredFilterPipe } from "./pipes/registered.pipe";
import { PublishedDataService } from "./published-data.service";
import {
  PublishedData,
  PublishedDataDocument,
} from "./schemas/published-data.schema";
import { ValidatorService } from "./validator.service";
import { PublishedDataConfigDto } from "./dto/published-data-config.dto";
import {
  getSwaggerPublishedDataFilterContent,
  getSwaggerPublishedDataLimitsContent,
} from "./types/published-data-filter-content";

@ApiBearerAuth()
@ApiTags("published data v4")
/* NOTE: Generated SDK method names include "V4" twice:
 *  - From the controller class name (PublishedDataV4Controller)
 *  - From the route version (`version: '4'`)
 * This is intentional for versioned routing.
 */
@Controller({ path: "publisheddata", version: "4" })
export class PublishedDataV4Controller {
  private readonly publicURLprefix: string | undefined;

  constructor(
    private readonly attachmentsService: AttachmentsService,
    private readonly configService: ConfigService,
    private readonly datasetsService: DatasetsService,
    private readonly datasetsController: DatasetsV4Controller,
    private readonly httpService: HttpService,
    private readonly proposalsService: ProposalsService,
    private readonly publishedDataService: PublishedDataService,
    private caslAbilityFactory: CaslAbilityFactory,
    private validatorService: ValidatorService,
  ) {
    this.publicURLprefix = this.configService.get<string>("publicURLprefix");
  }

  @AllowAny()
  @Get("config")
  @ApiResponse({
    status: HttpStatus.OK,
    type: PublishedDataConfigDto,
  })
  async getConfig(): Promise<Record<string, unknown> | null> {
    return this.publishedDataService.getConfig();
  }

  // POST /publisheddata
  @UseGuards(PoliciesGuard)
  @CheckPolicies("publisheddata", (ability: AppAbility) =>
    ability.can(Action.Create, PublishedData),
  )
  @Post()
  async create(
    @Body() createPublishedDataDto: CreatePublishedDataV4Dto,
  ): Promise<PublishedData> {
    await this.validatorService.validate(createPublishedDataDto);
    return this.publishedDataService.create(createPublishedDataDto);
  }

  // GET /publisheddata
  @AllowAny()
  @Get()
  @ApiQuery({
    name: "filter",
    description:
      "JSON filter with where conditions, fields, and limits (pagination and sorting). " +
      "filter.limits takes precedence over the standalone limits parameter.",
    required: false,
    type: String,
    content: getSwaggerPublishedDataFilterContent(),
  })
  @ApiQuery({
    name: "limits",
    description:
      "Optional legacy JSON pagination and sorting. Prefer filter.limits. " +
      "Ignored when filter.limits is supplied; the two objects are not merged.",
    required: false,
    type: String,
    content: getSwaggerPublishedDataLimitsContent(),
  })
  @ApiResponse({
    status: HttpStatus.OK,
    type: PublishedData,
    isArray: true,
    description: "Results with a published documents array",
  })
  async findAll(
    @Req() request: Request,
    @Query(...V4_FILTER_PIPE, RegisteredFilterPipe)
    filter?: {
      filter: IPublishedDataFilters;
      fields: FilterQuery<PublishedDataDocument>;
      limits: ILimitsFilter;
    },
  ) {
    const publishedDataFilters: IPublishedDataFilters = filter?.filter ?? {};
    const publishedDataLimits: {
      skip?: number;
      limit?: number;
      order?: string;
    } = filter?.limits ?? {};

    if (!publishedDataFilters.limits) {
      publishedDataFilters.limits = publishedDataLimits;
    }

    const ability = this.caslAbilityFactory.publishedDataAccess(
      request.user as JWTUser,
    );

    if (ability.cannot(Action.AccessAny, PublishedData)) {
      publishedDataFilters.where = {
        ...publishedDataFilters.where,
        $or: [
          { status: PublishedDataStatus.PUBLIC },
          { status: PublishedDataStatus.REGISTERED },
          { status: PublishedDataStatus.AMENDED },
          {
            status: PublishedDataStatus.PRIVATE,
            createdBy: (request.user as JWTUser)?.username,
          },
        ],
      };
    }

    return this.publishedDataService.findAll(publishedDataFilters);
  }

  // GET /publisheddata/count
  @AllowAny()
  @Get("/count")
  @ApiQuery({
    name: "filter",
    description:
      "JSON filter with where conditions and optional limits.limit/limits.skip, " +
      "which apply to the count itself. Projection and sorting have no effect.",
    required: false,
    type: String,
    content: getSwaggerPublishedDataFilterContent(true),
  })
  @ApiResponse({
    status: HttpStatus.OK,
    type: ICount,
    isArray: false,
    description: "Results with a count of the published documents",
  })
  async count(
    @Req() request: Request,
    @Query(...V4_FILTER_PIPE, RegisteredFilterPipe)
    filter?: {
      filter: IPublishedDataFilters;
      fields: FilterQuery<PublishedDataDocument>;
    },
  ) {
    const jsonFilters: IPublishedDataFilters = filter?.filter ?? {};

    const ability = this.caslAbilityFactory.publishedDataAccess(
      request.user as JWTUser,
    );

    if (ability.cannot(Action.AccessAny, PublishedData)) {
      jsonFilters.where = {
        ...jsonFilters.where,
        $or: [
          { status: PublishedDataStatus.PUBLIC },
          { status: PublishedDataStatus.REGISTERED },
          { status: PublishedDataStatus.AMENDED },
          {
            status: PublishedDataStatus.PRIVATE,
            createdBy: (request.user as JWTUser)?.username,
          },
        ],
      };
    }

    const options: QueryOptions = {
      limit: jsonFilters?.limits?.limit,
      skip: jsonFilters?.limits?.skip,
    };

    return this.publishedDataService.countDocuments(
      { where: jsonFilters.where },
      options,
    );
  }

  // GET /publisheddata/formpopulate
  @UseGuards(PoliciesGuard)
  @CheckPolicies("publisheddata", (ability: AppAbility) =>
    ability.can(Action.Read, PublishedData),
  )
  @Get("/formpopulate")
  @ApiQuery({
    name: "pid",
    description: "Dataset pid used to fetch form data.",
    required: true,
    type: String,
    isArray: true,
    explode: true,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    type: FormPopulateData,
    isArray: false,
    description: "Return form populate data",
  })
  async formPopulate(
    @Req() request: Request,
    @Query("pid") pid: string[] | string,
  ) {
    pid = Array.isArray(pid) ? pid : [pid];
    const formData: FormPopulateData = {};
    const dataset =
      (await this.datasetsController.checkPermissionsForDatasetExtended(
        request,
        pid[0],
        Action.Read,
      )) as unknown as DatasetClass;

    let proposalId;
    if (dataset) {
      formData.resourceType = dataset.type;
      formData.description = dataset.description;
      if ("proposalIds" in dataset) {
        proposalId = dataset.proposalIds![0];
      }
    }

    let proposal;
    if (proposalId) {
      proposal = await this.proposalsService.findOne({ proposalId });
    }

    if (proposal) {
      formData.title = proposal.title;
      formData.abstract = proposal.abstract;
    }

    const attachment = await this.attachmentsService.findOne({
      datasetId: pid,
    });

    if (attachment) {
      formData.thumbnail = attachment.thumbnail;
    }

    const dto: PartialUpdatePublishedDataV4Dto = {
      datasetPids: pid,
      metadata: {},
    };
    await this.validatorService.validate(dto);
    formData.metadata = dto.metadata;

    return formData;
  }

  getAccessBasedFilters(request: Request, doi: string) {
    const filter: FilterQuery<PublishedData> = {
      doi,
    };
    const ability = this.caslAbilityFactory.publishedDataAccess(
      request.user as JWTUser,
    );
    if (ability.cannot(Action.AccessAny, PublishedData)) {
      filter.$or = [
        { createdBy: (request.user as JWTUser)?.username },
        { status: PublishedDataStatus.REGISTERED },
        { status: PublishedDataStatus.PUBLIC },
        { status: PublishedDataStatus.AMENDED },
      ];
      return filter;
    }

    return filter;
  }

  // GET /publisheddata/:id
  @AllowAny()
  @ApiOperation({
    summary: "It returns the published data requested.",
    description:
      "It returns the published data requested through the id specified.",
  })
  @ApiParam({
    name: "id",
    description: "Id of the published data to return",
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    type: PublishedData,
    isArray: false,
    description: "Return published data with id specified",
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: "PublishedData not found",
  })
  @Get("/:id")
  async findOne(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<PublishedData | null> {
    const filter = this.getAccessBasedFilters(request, id);

    const publishedData = await this.publishedDataService.findOne(filter);

    if (!publishedData) {
      throw new NotFoundException(`Published data with doi ${id} not found.`);
    }

    return publishedData;
  }

  private async validateMergedUpdate(
    publishedData: PublishedData,
    update: PartialUpdatePublishedDataV4Dto,
  ): Promise<UpdatePublishedDataV4Dto> {
    const record = (
      publishedData as PublishedDataDocument
    ).toObject<PublishedData>();
    const merged: UpdatePublishedDataV4Dto = { ...record, ...update };
    await this.validatorService.validate(merged);

    return merged;
  }

  // PATCH /publisheddata/:id
  @UseGuards(AuthenticatedPoliciesGuard)
  @CheckPolicies("publisheddata", (ability: AppAbility) =>
    ability.can(Action.Update, PublishedData),
  )
  @ApiResponse({
    status: HttpStatus.OK,
    type: PublishedData,
    isArray: false,
    description: "Return updated published data with id specified",
  })
  @Patch("/:id")
  async update(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() updatePublishedDataDto: PartialUpdatePublishedDataV4Dto,
  ): Promise<PublishedData | null> {
    const filter = this.getAccessBasedFilters(request, id);

    const publishedData = await this.publishedDataService.findOne(filter);
    if (!publishedData) {
      throw new NotFoundException(`Published data with id ${id} not found.`);
    }

    const ability = this.caslAbilityFactory.publishedDataAccess(
      request.user as JWTUser,
    );

    const canAccessAny = ability.can(Action.AccessAny, PublishedData);

    if (canAccessAny) {
      if (
        publishedData.status === PublishedDataStatus.REGISTERED ||
        publishedData.status === PublishedDataStatus.AMENDED
      ) {
        throw new HttpException(
          `Published data with id ${id} is already registered or amended. It cannot be updated.`,
          HttpStatus.BAD_REQUEST,
        );
      }
    } else {
      if (publishedData.status !== PublishedDataStatus.PRIVATE) {
        throw new HttpException(
          `Published data can only be resynced if it is in ${PublishedDataStatus.PRIVATE} state.`,
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    const merged = await this.validateMergedUpdate(
      publishedData,
      updatePublishedDataDto,
    );

    return this.publishedDataService.update({ doi: id }, merged);
  }

  // POST /publisheddata/:id/publish
  @UseGuards(AuthenticatedPoliciesGuard)
  @CheckPolicies("publisheddata", (ability: AppAbility) =>
    ability.can(Action.Update, PublishedData),
  )
  @ApiResponse({
    status: HttpStatus.OK,
    type: PublishedData,
    isArray: false,
    description: "Return published data with id specified after publishing",
  })
  @Post("/:id/publish")
  async publish(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<PublishedData | null> {
    const filter = this.getAccessBasedFilters(request, id);
    const publishedData = await this.publishedDataService.findOne(filter);

    if (!publishedData) {
      throw new NotFoundException(`Published data with id ${id} not found.`);
    }

    if (publishedData?.status !== PublishedDataStatus.PRIVATE) {
      throw new HttpException(
        `Published data can only be published if it is in ${PublishedDataStatus.PRIVATE} state.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const validationErrors =
      await this.validatorService.validate(publishedData);
    if (validationErrors) {
      throw new HttpException(validationErrors, HttpStatus.BAD_REQUEST);
    }

    // Make datasets in publishedData datasetPids array public
    const datasetPids = publishedData.datasetPids;
    await Promise.all(
      datasetPids.map(async (pid) => {
        await this.datasetsController.findByIdAndUpdate(request, pid, {
          isPublished: true,
        });
      }),
    );

    return this.publishedDataService.update(
      { doi: id },
      { status: PublishedDataStatus.PUBLIC },
    );
  }

  // POST /publisheddata/:id/amend
  @UseGuards(AuthenticatedPoliciesGuard)
  @CheckPolicies("publisheddata", (ability: AppAbility) =>
    ability.can(Action.Update, PublishedData),
  )
  @ApiResponse({
    status: HttpStatus.OK,
    type: PublishedData,
    isArray: false,
    description: "Return amended data with id specified",
  })
  @Post("/:id/amend")
  async amend(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<PublishedData | null> {
    const ability = this.caslAbilityFactory.publishedDataAccess(
      request.user as JWTUser,
    );

    const canAccessAny = ability.can(Action.AccessAny, PublishedData);

    if (!canAccessAny) {
      throw new HttpException(
        "Only admin users can amend published data.",
        HttpStatus.FORBIDDEN,
      );
    }

    const publishedData = await this.publishedDataService.findOne({ doi: id });

    if (!publishedData) {
      throw new NotFoundException(`Published data with id ${id} not found.`);
    }

    if (publishedData?.status !== PublishedDataStatus.REGISTERED) {
      throw new HttpException(
        `Published data can only be amended if it is in ${PublishedDataStatus.REGISTERED} state.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    // TODO: Check if there is any other change needed before amending

    return this.publishedDataService.update(
      { doi: id },
      { status: PublishedDataStatus.AMENDED },
    );
  }

  // DELETE /publisheddata/:id
  @UseGuards(AuthenticatedPoliciesGuard)
  @CheckPolicies("publisheddata", (ability: AppAbility) =>
    ability.can(Action.Delete, PublishedData),
  )
  @Delete("/:id")
  async remove(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const publishedData = await this.publishedDataService.findOne({ doi: id });
    if (!publishedData) {
      throw new NotFoundException(`Published data with id ${id} not found.`);
    }

    const ability = this.caslAbilityFactory.publishedDataAccess(
      request.user as JWTUser,
    );

    const canAccessAny = ability.can(Action.AccessAny, PublishedData);

    if (canAccessAny) {
      if (
        publishedData.status === PublishedDataStatus.REGISTERED ||
        publishedData.status === PublishedDataStatus.AMENDED
      ) {
        throw new HttpException(
          `Published data with id ${id} is already registered or amended. It cannot be removed.`,
          HttpStatus.BAD_REQUEST,
        );
      }
    } else {
      if (publishedData.status !== PublishedDataStatus.PRIVATE) {
        throw new HttpException(
          `Published data can only be removed if it is in ${PublishedDataStatus.PRIVATE} state.`,
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    return this.publishedDataService.remove({ doi: id });
  }

  // POST /publisheddata/:id/register
  @UseGuards(AuthenticatedPoliciesGuard)
  @CheckPolicies("publisheddata", (ability: AppAbility) =>
    ability.can(Action.Update, PublishedData),
  )
  @Post("/:id/register")
  async register(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<IRegister | null> {
    const filter = this.getAccessBasedFilters(request, id);
    const publishedData = await this.publishedDataService.findOne(filter);

    if (!publishedData) {
      throw new NotFoundException(`Published data with id ${id} not found.`);
    }

    const data = {
      registeredTime: new Date(),
      status: PublishedDataStatus.REGISTERED,
    };

    publishedData.registeredTime = data.registeredTime;
    publishedData.status = data.status;

    const validationErrors =
      await this.validatorService.validate(publishedData);
    if (validationErrors) {
      throw new HttpException(validationErrors, HttpStatus.BAD_REQUEST);
    }

    const mergePatchRequest = cloneDeep(request);
    mergePatchRequest.headers["content-type"] = "application/merge-patch+json";
    await Promise.all(
      publishedData.datasetPids.map(async (pid) => {
        await this.datasetsController.findByIdAndUpdate(
          mergePatchRequest,
          pid,
          {
            isPublished: true,
            datasetlifecycle: { publishedOn: data.registeredTime },
          },
        );
      }),
    );

    const registerDoiUri = this.configService.get<string>("registerDoiUri");
    if (registerDoiUri && registerDoiUri.trim().length > 0) {
      let doiProviderCredentials = {
        username: "removed",
        password: "removed",
      };

      const username = this.configService.get<string>("doiUsername");
      const password = this.configService.get<string>("doiPassword");

      if (username && password) {
        doiProviderCredentials = {
          username,
          password,
        };
      }

      const authorization = `${doiProviderCredentials.username}:${doiProviderCredentials.password}`;
      const jsonData = this.doiRegistrationJSON(publishedData);
      const registerDataciteDoiOptions = {
        method: "POST",
        url: `${registerDoiUri}`,
        headers: {
          accept: "application/vnd.api+json",
          "content-type": "application/json",
          authorization: `Basic ${Buffer.from(authorization).toString("base64")}`,
        },
        data: jsonData,
      };

      try {
        await firstValueFrom(
          this.httpService.request(registerDataciteDoiOptions),
        );
      } catch (err) {
        Logger.error(
          `DataCite DOI registration failed for ${publishedData.doi}`,
          "PublishedDataController.register",
        );

        handleAxiosRequestError(err, "PublishedDataController.register");
        throw new HttpException(
          `Error occurred: ${err}`,
          HttpStatus.FAILED_DEPENDENCY,
        );
      }
    }

    const res = await this.publishedDataService.update(
      { doi: publishedData.doi },
      { status: PublishedDataStatus.REGISTERED, registeredTime: new Date() },
    );

    return res;
  }

  // POST /publisheddata/:id/resync
  @UseGuards(AuthenticatedPoliciesGuard)
  @CheckPolicies("publisheddata", (ability: AppAbility) =>
    ability.can(Action.Update, PublishedData),
  )
  @ApiOperation({
    summary: "Edits published data.",
    description:
      "It edits published data and resyncs with OAI Provider if it is defined.",
  })
  @ApiParam({
    name: "id",
    description: "The DOI of the published data.",
    type: String,
  })
  @ApiBody({
    description:
      "The edited data that will be updated in the database and with OAI Provider if defined.",
    type: PartialUpdatePublishedDataV4Dto,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    isArray: false,
    description:
      "Return the result of resync with OAI Provider if defined, or null.",
  })
  @Post("/:id/resync")
  async resync(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() data: PartialUpdatePublishedDataV4Dto,
  ): Promise<IRegister | null> {
    const filter = this.getAccessBasedFilters(request, id);

    const publishedData = await this.publishedDataService.findOne(filter);
    if (!publishedData) {
      throw new NotFoundException(`Published data with id ${id} not found.`);
    }

    const ability = this.caslAbilityFactory.publishedDataAccess(
      request.user as JWTUser,
    );

    const canAccessAny = ability.can(Action.AccessAny, PublishedData);

    if (canAccessAny) {
      if (
        publishedData.status === PublishedDataStatus.REGISTERED ||
        publishedData.status === PublishedDataStatus.AMENDED
      ) {
        throw new HttpException(
          `Published data with id ${id} is already registered or amended. It cannot be resynced.`,
          HttpStatus.BAD_REQUEST,
        );
      }
    } else {
      if (publishedData.status !== PublishedDataStatus.PRIVATE) {
        throw new HttpException(
          `Published data can only be resynced if it is in ${PublishedDataStatus.PRIVATE} state.`,
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    const merged = await this.validateMergedUpdate(publishedData, data);

    const res = await this.publishedDataService.update({ doi: id }, merged);
    return res ? { doi: res.doi } : null;
  }

  doiRegistrationJSON(publishedData: PublishedData): object {
    const { title, abstract, metadata, doi } = publishedData;
    const {
      creators,
      contributors,
      resourceType,
      publisher,
      publicationYear,
      subjects,
      descriptions,
      relatedItems,
      relatedIdentifiers,
      language,
      dates,
      sizes,
      formats,
      rightsList,
      geoLocations,
      fundingReferences,
      landingPage,
    } = metadata ?? {};

    const landingPageBase =
      typeof landingPage === "string" &&
      (landingPage.startsWith("https://") || landingPage.startsWith("http://"))
        ? landingPage
        : `https://${landingPage}`;
    if (!landingPage && !this.publicURLprefix) {
      Logger.error(
        `Cannot build DOI landing page URL for ${doi}: neither metadata.landingPage nor PUBLIC_URL_PREFIX is set.`,
        "PublishedDataV4Controller.doiRegistrationJSON",
      );
      throw new HttpException(
        "DOI landing page URL could not be determined.",
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const url = landingPage
      ? `${landingPageBase}${encodeURIComponent(doi)}`
      : `${this.publicURLprefix}${encodeURIComponent(doi)}`;

    const descriptionsArray = [
      { description: abstract, descriptionType: "Abstract", lang: "en" },
      ...((descriptions as []) || []),
    ];

    const registrationData = {
      data: {
        type: "dois",
        attributes: {
          event: "publish",
          doi: doi,
          titles: [
            {
              lang: "en",
              title: title,
            },
          ],
          descriptions: descriptionsArray,
          publicationYear: publicationYear,
          subjects: subjects,
          creators: creators,
          publisher: publisher,
          contributors: contributors,
          types: { resourceTypeGeneral: "Dataset", resourceType: resourceType },
          relatedItems: relatedItems,
          relatedIdentifiers: relatedIdentifiers,
          language: language,
          dates: dates,
          sizes: sizes,
          formats: formats,
          rightsList: rightsList,
          geoLocations: geoLocations,
          fundingReferences: fundingReferences,
          url: url,
        },
      },
    };

    return registrationData;
  }
}
