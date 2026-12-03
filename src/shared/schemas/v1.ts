import { z } from 'zod';

const SearchResultItem = z
  .object({
    id: z.string(),
    title: z.string(),
    subtitle: z.string().nullable(),
    status: z.string().nullable(),
    category: z.string(),
    navigateTo: z.string(),
    icon: z.string().nullable(),
    metadata: z.object({}).partial().passthrough(),
  })
  .passthrough();
const GlobalSearchResults = z
  .object({
    requests: z.array(SearchResultItem),
    customers: z.array(z.unknown()),
    properties: z.array(z.unknown()),
  })
  .passthrough();
const GlobalSearchResult = z
  .object({ results: GlobalSearchResults, totalCount: z.number().int() })
  .passthrough();
const AddressDto = z
  .object({
    houseNumber: z.string().nullable(),
    projectName: z.string().nullable(),
    moo: z.string().nullable(),
    soi: z.string().nullable(),
    road: z.string().nullable(),
    subDistrict: z.string().nullable(),
    district: z.string().nullable(),
    province: z.string().nullable(),
    postcode: z.string().nullable(),
  })
  .passthrough();
const RequestTitleDocumentDto = z
  .object({
    id: z.string().uuid().nullable(),
    titleId: z.string().uuid().nullable(),
    documentId: z.string().uuid().nullable(),
    documentType: z.string().nullable(),
    fileName: z.string().nullable(),
    prefix: z.string().nullable(),
    set: z.number().int(),
    notes: z.string().nullable(),
    filePath: z.string().nullable(),
    isRequired: z.boolean(),
    uploadedBy: z.string().nullable(),
    uploadedByName: z.string().nullable(),
    uploadedAt: z.string().datetime({ offset: true }),
  })
  .partial()
  .passthrough();
const RequestTitleDto = z
  .object({
    id: z.string().uuid().nullable(),
    requestId: z.string().uuid(),
    collateralType: z.string(),
    collateralStatus: z.boolean(),
    titleNumber: z.string().nullable(),
    titleType: z.string().nullable(),
    titleDetail: z.string().nullable(),
    bookNumber: z.string().nullable(),
    pageNumber: z.string().nullable(),
    landParcelNumber: z.string().nullable(),
    surveyNumber: z.string().nullable(),
    mapSheetNumber: z.string().nullable(),
    rawang: z.string().nullable(),
    aerialMapName: z.string().nullable(),
    aerialMapNumber: z.string().nullable(),
    areaRai: z.number().int().nullable(),
    areaNgan: z.number().int().nullable(),
    areaSquareWa: z.number().nullable(),
    ownerName: z.string().nullable(),
    vehicleType: z.string().nullable(),
    vehicleLocation: z.string().nullable(),
    vin: z.string().nullable(),
    licensePlateNumber: z.string().nullable(),
    vesselType: z.string().nullable(),
    vesselLocation: z.string().nullable(),
    hin: z.string().nullable(),
    vesselRegistrationNumber: z.string().nullable(),
    registrationStatus: z.boolean(),
    registrationNumber: z.string().nullable(),
    machineType: z.string().nullable(),
    installationStatus: z.string().nullable(),
    invoiceNumber: z.string().nullable(),
    numberOfMachine: z.number().int().nullable(),
    buildingType: z.string().nullable(),
    usableArea: z.number().nullable(),
    numberOfBuilding: z.number().int().nullable(),
    condoName: z.string().nullable(),
    buildingNumber: z.string().nullable(),
    roomNumber: z.string().nullable(),
    floorNumber: z.string().nullable(),
    titleAddress: AddressDto,
    dopaAddress: AddressDto,
    notes: z.string().nullable(),
    documents: z.array(RequestTitleDocumentDto),
  })
  .partial()
  .passthrough();
const GetRequestTitlesByRequestIdResponse = z
  .object({ requestTitles: z.array(RequestTitleDto) })
  .passthrough();
const GetRequestTitleByIdResponse = z
  .object({
    id: z.string().uuid(),
    requestId: z.string().uuid(),
    collateralType: z.string(),
    collateralStatus: z.boolean().nullable(),
    titleNo: z.string().nullable(),
    deedType: z.string().nullable(),
    titleDetail: z.string().nullable(),
    rawang: z.string().nullable(),
    landNo: z.string().nullable(),
    surveyNo: z.string().nullable(),
    areaRai: z.number().int().nullable(),
    areaNgan: z.number().int().nullable(),
    areaSquareWa: z.number().nullable(),
    ownerName: z.string().nullable(),
    registrationNumber: z.string().nullable(),
    vehicleType: z.string().nullable(),
    vehicleAppointmentLocation: z.string().nullable(),
    chassisNumber: z.string().nullable(),
    machineStatus: z.string().nullable(),
    machineType: z.string().nullable(),
    installationStatus: z.string().nullable(),
    invoiceNumber: z.string().nullable(),
    numberOfMachinery: z.number().int().nullable(),
    buildingType: z.string().nullable(),
    usableArea: z.number().nullable(),
    noOfBuilding: z.number().int().nullable(),
    titleAddress: AddressDto,
    dopaAddress: AddressDto,
  })
  .passthrough();
const UserInfoDto = z.object({ userId: z.string(), username: z.string() }).passthrough();
/** Mirrors Request.Contracts.Requests.Dtos.RequestorDetailDto — returned by GET /requests/{id} */
const RequestorDetailDto = z
  .object({
    employeeId: z.string(),
    name: z.string(),
    email: z.string().nullable(),
    contactNo: z.string().nullable(),
    aoCode: z.string().nullable(),
    costCenterCode: z.string().nullable(),
    costCenterDescription: z.string().nullable(),
    department: z.string().nullable(),
  })
  .passthrough();
const LoanDetailDto = z
  .object({
    bankingSegment: z.string().nullable(),
    loanApplicationNumber: z.string().nullable(),
    facilityLimit: z.number().nullable(),
    additionalFacilityLimit: z.number().nullable(),
    previousFacilityLimit: z.number().nullable(),
    totalSellingPrice: z.number().nullable(),
  })
  .passthrough();
const AddressDto2 = z
  .object({
    houseNumber: z.string().nullable(),
    projectName: z.string().nullable(),
    moo: z.string().nullable(),
    soi: z.string().nullable(),
    road: z.string().nullable(),
    subDistrict: z.string().nullable(),
    district: z.string().nullable(),
    province: z.string().nullable(),
    postcode: z.string().nullable(),
  })
  .passthrough();
const ContactDto = z
  .object({
    contactPersonName: z.string().nullable(),
    contactPersonPhone: z.string().nullable(),
    dealerCode: z.string().nullable(),
  })
  .passthrough();
const AppointmentDto = z
  .object({
    appointmentDateTime: z.string().datetime({ offset: true }).nullable(),
    appointmentLocation: z.string().nullable(),
  })
  .passthrough();
const FeeDto = z
  .object({
    feePaymentType: z.string().nullable(),
    feeNotes: z.string().nullable(),
    absorbedAmount: z.number().nullable(),
    totalSellingPrice: z.number().nullish().default(null),
  })
  .passthrough();
const RequestDetailDto = z
  .object({
    hasAppraisalBook: z.boolean(),
    loanDetail: LoanDetailDto.nullable(),
    prevAppraisalId: z.string().uuid().nullable(),
    prevAppraisalNumber: z.string().nullable(),
    address: AddressDto2.nullable(),
    contact: ContactDto.nullable(),
    appointment: AppointmentDto.nullable(),
    fee: FeeDto.nullable(),
  })
  .passthrough();
const RequestCustomerDto = z
  .object({ name: z.string().nullable(), contactNumber: z.string().nullable() })
  .passthrough();
const RequestPropertyDto = z
  .object({
    propertyType: z.string().nullable(),
    buildingType: z.string().nullable(),
    sellingPrice: z.number().nullable(),
  })
  .passthrough();
const RequestDocumentDto = z
  .object({
    id: z.string().uuid().nullable(),
    requestId: z.string().uuid(),
    documentId: z.string().uuid().nullable(),
    documentType: z.string(),
    fileName: z.string().nullable(),
    prefix: z.string().nullable(),
    set: z.number().int().nullable(),
    notes: z.string().nullable(),
    filePath: z.string().nullable(),
    source: z.string().nullable(),
    isRequired: z.boolean(),
    uploadedBy: z.string().nullable(),
    uploadedByName: z.string().nullable(),
    uploadedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const UpdateRequestRequest = z
  .object({
    purpose: z.string().nullable(),
    channel: z.string().nullable(),
    requestorEmployeeId: z.string(),
    creator: UserInfoDto,
    priority: z.string().nullable(),
    isPma: z.boolean(),
    detail: RequestDetailDto.nullable(),
    customers: z.array(RequestCustomerDto).nullable(),
    properties: z.array(RequestPropertyDto).nullable(),
    titles: z.array(RequestTitleDto).nullable(),
    documents: z.array(RequestDocumentDto).nullable(),
  })
  .passthrough();
const UpdateRequestResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const GetRequestByIdResponse = z
  .object({
    id: z.string().uuid(),
    requestNumber: z.string().nullable(),
    status: z.string(),
    purpose: z.string().nullable(),
    channel: z.string().nullable(),
    requestedAt: z.string().datetime({ offset: true }).nullable(),
    requestor: RequestorDetailDto,
    creator: UserInfoDto,
    priority: z.string().nullable(),
    isPma: z.boolean(),
    isPeriodicalReappraisal: z.boolean().optional(),
    // The Construction Inspection round stamped on this request's own appraisal; null until that
    // appraisal exists (and for any other purpose)
    inspectionNumber: z.number().int().nullable().optional(),
    detail: RequestDetailDto.nullable(),
    customers: z.array(RequestCustomerDto).nullable(),
    properties: z.array(RequestPropertyDto).nullable(),
    titles: z.array(RequestTitleDto).nullable(),
    documents: z.array(RequestDocumentDto).nullable(),
  })
  .partial()
  .passthrough();
const DeleteRequestResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const UpdateDraftRequestRequest = z
  .object({
    purpose: z.string().nullable(),
    channel: z.string().nullable(),
    requestorEmployeeId: z.string(),
    creator: UserInfoDto,
    priority: z.string().nullable(),
    isPma: z.boolean(),
    detail: RequestDetailDto.nullable(),
    customers: z.array(RequestCustomerDto).nullable(),
    properties: z.array(RequestPropertyDto).nullable(),
    titles: z.array(RequestTitleDto).nullable(),
    documents: z.array(RequestDocumentDto).nullable(),
  })
  .passthrough();
const UpdateDraftRequestResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const SubmitRequestResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const GetRequestListItem = z
  .object({
    id: z.string().uuid(),
    requestNumber: z.string(),
    status: z.string(),
    purpose: z.string().nullable(),
    channel: z.string().nullable(),
    priority: z.string().nullable(),
    customerName: z.string().nullable(),
    contactNumber: z.string().nullable(),
    createdAt: z.string().datetime({ offset: true }),
  })
  .partial()
  .passthrough();
const PaginatedResultOfGetRequestListItem = z
  .object({
    items: z.array(GetRequestListItem),
    count: z.number().int(),
    pageNumber: z.number().int(),
    pageSize: z.number().int(),
  })
  .passthrough();
const GetRequestsResponse = z.object({ result: PaginatedResultOfGetRequestListItem }).passthrough();
const RequestCommentDto = z
  .object({
    id: z.string().uuid(),
    requestId: z.string().uuid(),
    comment: z.string(),
    commentedBy: z.string(),
    commentedByName: z.string(),
    commentedAt: z.string().datetime({ offset: true }),
    lastModifiedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const CreateRequestRequest = z
  .object({
    sessionId: z.string().uuid().nullable(),
    purpose: z.string().nullable(),
    channel: z.string().nullable(),
    requestorEmployeeId: z.string(),
    creator: UserInfoDto,
    priority: z.string().nullable(),
    isPma: z.boolean(),
    detail: RequestDetailDto.nullable(),
    customers: z.array(RequestCustomerDto).nullable(),
    properties: z.array(RequestPropertyDto).nullable(),
    titles: z.array(RequestTitleDto).nullable(),
    documents: z.array(RequestDocumentDto).nullable(),
    comments: z.array(RequestCommentDto).nullable(),
  })
  .passthrough();
const CreateRequestResponse = z.object({ id: z.string().uuid() }).passthrough();
const CreateDraftRequestRequest = z
  .object({
    sessionId: z.string().uuid().nullable(),
    purpose: z.string().nullable(),
    channel: z.string().nullable(),
    requestorEmployeeId: z.string(),
    creator: UserInfoDto,
    priority: z.string().nullable(),
    isPma: z.boolean(),
    detail: RequestDetailDto.nullable(),
    customers: z.array(RequestCustomerDto).nullable(),
    properties: z.array(RequestPropertyDto).nullable(),
    titles: z.array(RequestTitleDto).nullable(),
    documents: z.array(RequestDocumentDto).nullable(),
    comments: z.array(RequestCommentDto).nullable(),
  })
  .passthrough();
const CreateDraftRequestResponse = z.object({ id: z.string().uuid() }).passthrough();
const DocumentItemDto = z
  .object({
    id: z.string().uuid(),
    documentId: z.string().uuid().nullable(),
    documentType: z.string().nullable(),
    documentTypeName: z.string().nullable(),
    fileName: z.string().nullable(),
    filePath: z.string().nullable(),
    notes: z.string().nullable(),
    isRequired: z.boolean(),
    uploadedBy: z.string().nullable(),
    uploadedByName: z.string().nullable(),
    uploadedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const DocumentSectionDto = z
  .object({
    titleId: z.string().uuid().nullable(),
    titleIdentifier: z.string().nullable(),
    collateralType: z.string().nullable(),
    collateralTypeName: z.string().nullable(),
    sectionLabel: z.string().nullable(),
    totalDocuments: z.number().int(),
    uploadedDocuments: z.number().int(),
    documents: z.array(DocumentItemDto),
  })
  .passthrough();
const GetRequestDocumentsByRequestIdResponse = z
  .object({
    totalDocuments: z.number().int(),
    totalUploaded: z.number().int(),
    sections: z.array(DocumentSectionDto),
  })
  .passthrough();
const UpdateRequestCommentRequest = z.object({ comment: z.string() }).passthrough();
const UpdateRequestCommentResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const RemoveRequestCommentResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const GetRequestCommentByIdResponse = z
  .object({
    id: z.string().uuid(),
    requestId: z.string().uuid(),
    comment: z.string(),
    commentedBy: z.string(),
    commentedByName: z.string(),
    commentedAt: z.string().datetime({ offset: true }),
    lastModifiedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const GetRequestCommentsByRequestIdResponse = z
  .object({ comments: z.array(RequestCommentDto) })
  .passthrough();
const AddRequestCommentRequest = z
  .object({ comment: z.string(), commentedBy: z.string(), commentedByName: z.string() })
  .passthrough();
const AddRequestCommentResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const ApplicationDocumentChecklistItem = z
  .object({
    code: z.string(),
    name: z.string(),
    category: z.string().nullable(),
    isRequired: z.boolean(),
    isUploaded: z.boolean(),
    notes: z.string().nullable(),
  })
  .passthrough();
const TitleDocumentChecklistItem = z
  .object({
    code: z.string(),
    name: z.string(),
    category: z.string().nullable(),
    isRequired: z.boolean(),
    isUploaded: z.boolean(),
    notes: z.string().nullable(),
  })
  .passthrough();
const TitleDocumentChecklistGroup = z
  .object({
    titleId: z.string().uuid(),
    collateralType: z.string().nullable(),
    ownerName: z.string().nullable(),
    documents: z.array(TitleDocumentChecklistItem),
  })
  .passthrough();
const GetRequestDocumentChecklistResponse = z
  .object({
    applicationDocuments: z.array(ApplicationDocumentChecklistItem),
    titleDocuments: z.array(TitleDocumentChecklistGroup),
    isComplete: z.boolean(),
    missingRequiredCount: z.number().int(),
  })
  .passthrough();
const PermissionDto = z
  .object({ id: z.string().uuid(), permissionCode: z.string(), description: z.string() })
  .passthrough();
const RoleDto = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
    description: z.string(),
    permissions: z.array(PermissionDto),
  })
  .passthrough();
const PaginatedResultOfRoleDto = z
  .object({
    items: z.array(RoleDto),
    count: z.number().int(),
    pageNumber: z.number().int(),
    pageSize: z.number().int(),
  })
  .passthrough();
const GetRoleResult = z.object({ result: PaginatedResultOfRoleDto }).passthrough();
const CreateRoleRequest = z
  .object({ name: z.string(), description: z.string(), permissions: z.array(z.string().uuid()) })
  .passthrough();
const CreateRoleResponse = z.object({ id: z.string().uuid() }).passthrough();
const GetRoleByIdResponse = z
  .object({ id: z.string().uuid(), name: z.string(), permissions: z.array(PermissionDto) })
  .passthrough();
const DeleteRoleResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const PaginatedResultOfPermissionDto = z
  .object({
    items: z.array(PermissionDto),
    count: z.number().int(),
    pageNumber: z.number().int(),
    pageSize: z.number().int(),
  })
  .passthrough();
const GetPermissionResult = z.object({ result: PaginatedResultOfPermissionDto }).passthrough();
const CreatePermissionRequest = z
  .object({ permissionCode: z.string(), description: z.string() })
  .passthrough();
const CreatePermissionResponse = z.object({ id: z.string().uuid() }).passthrough();
const GetPermissionByIdResponse = z
  .object({ id: z.string().uuid(), permissionCode: z.string(), description: z.string() })
  .passthrough();
const DeletePermissionResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const UpdateProfileRequest = z
  .object({
    firstName: z.string(),
    lastName: z.string(),
    avatarUrl: z.string().nullable(),
    position: z.string().nullable(),
    department: z.string().nullable(),
  })
  .passthrough();
const UpdateProfileResponse = z
  .object({
    id: z.string().uuid(),
    username: z.string(),
    email: z.string().nullable(),
    firstName: z.string(),
    lastName: z.string(),
    avatarUrl: z.string().nullable(),
    position: z.string().nullable(),
    department: z.string().nullable(),
  })
  .passthrough();
const TokenRequest = z
  .object({
    grantType: z.string(),
    clientId: z.string(),
    code: z.string(),
    codeVerifier: z.string(),
    redirectUri: z.string(),
  })
  .passthrough();
const RegisterUserPermissionDto = z
  .object({ permissionId: z.string().uuid(), isGranted: z.boolean() })
  .passthrough();
const RegisterUserRequest = z
  .object({
    username: z.string(),
    password: z.string(),
    email: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    avatarUrl: z.string().nullable(),
    position: z.string().nullable(),
    department: z.string().nullable(),
    companyId: z.string().uuid().nullable(),
    permissions: z.array(RegisterUserPermissionDto),
    roles: z.array(z.string().uuid()),
  })
  .passthrough();
const RegisterUserResponse = z.object({ id: z.string().uuid() }).passthrough();
const RegisterClientRequest = z
  .object({
    displayName: z.string(),
    clientType: z.string(),
    postLogoutRedirectUris: z.array(z.string().url()),
    redirectUris: z.array(z.string().url()),
    permissions: z.array(z.string()),
    requirements: z.array(z.string()),
  })
  .passthrough();
const RegisterClientResponse = z
  .object({ clientId: z.string().nullable(), clientSecret: z.string().nullable() })
  .passthrough();
const MeResponse = z
  .object({
    id: z.string().uuid(),
    username: z.string(),
    email: z.string().nullable(),
    firstName: z.string(),
    lastName: z.string(),
    avatarUrl: z.string().nullable(),
    position: z.string().nullable(),
    department: z.string().nullable(),
    companyId: z.string().uuid().nullable(),
    roles: z.array(z.string()),
    permissions: z.array(z.string()),
  })
  .passthrough();
const UpdateCompanyRequest = z
  .object({
    name: z.string(),
    taxId: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    street: z.string().nullable(),
    city: z.string().nullable(),
    province: z.string().nullable(),
    postalCode: z.string().nullable(),
    isActive: z.boolean(),
  })
  .passthrough();
const UpdateCompanyResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const CompanyDto = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
    taxId: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    street: z.string().nullable(),
    city: z.string().nullable(),
    province: z.string().nullable(),
    postalCode: z.string().nullable(),
    isActive: z.boolean(),
  })
  .passthrough();
const GetCompanyByIdResponse = z.object({ company: CompanyDto }).passthrough();
const DeleteCompanyResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const GetCompaniesResponse = z.object({ companies: z.array(CompanyDto) }).passthrough();
const CreateCompanyRequest = z
  .object({
    name: z.string(),
    taxId: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    street: z.string().nullable(),
    city: z.string().nullable(),
    province: z.string().nullable(),
    postalCode: z.string().nullable(),
  })
  .passthrough();
const CreateCompanyResponse = z.object({ id: z.string().uuid() }).passthrough();
const MarkNotificationAsReadResponse = z
  .object({ success: z.boolean(), message: z.string() })
  .passthrough();
const WorkflowStepDto = z
  .object({
    stateName: z.string(),
    isCompleted: z.boolean(),
    isCurrent: z.boolean(),
    assignedTo: z.string().nullable(),
    completedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const GetWorkflowStatusResponse = z
  .object({
    requestId: z.number().int(),
    currentState: z.string(),
    nextAssignee: z.string().nullable(),
    nextAssigneeType: z.string().nullable(),
    workflowSteps: z.array(WorkflowStepDto),
    updatedAt: z.string().datetime({ offset: true }),
  })
  .passthrough();
const NotificationType = z.unknown();
const NotificationDto = z
  .object({
    id: z.string().uuid(),
    title: z.string(),
    message: z.string(),
    type: NotificationType,
    createdAt: z.string().datetime({ offset: true }),
    isRead: z.boolean(),
    actionUrl: z.string().nullable(),
    metadata: z.object({}).partial().passthrough().nullable(),
  })
  .passthrough();
const GetUserNotificationsResponse = z
  .object({ notifications: z.array(NotificationDto) })
  .passthrough();
const ParameterDto = z
  .object({
    parId: z.number().int().nullable(),
    group: z.string().nullable(),
    country: z.string().nullable(),
    language: z.string().nullable(),
    code: z.string().nullable(),
    description: z.string().nullable(),
    isActive: z.boolean().nullable(),
    seqNo: z.number().int().nullable(),
  })
  .passthrough();
const UpdateDocumentTypeRequest = z
  .object({
    name: z.string(),
    description: z.string().nullable(),
    category: z.string().nullable(),
    sortOrder: z.number().int(),
    isActive: z.boolean(),
  })
  .passthrough();
const UpdateDocumentRequirementRequest = z
  .object({ isRequired: z.boolean(), isActive: z.boolean(), notes: z.string().nullable() })
  .passthrough();
const DocumentTypeDto = z
  .object({
    id: z.string().uuid(),
    code: z.string(),
    name: z.string(),
    description: z.string().nullable(),
    category: z.string().nullable(),
    isActive: z.boolean(),
    sortOrder: z.number().int(),
    createdOn: z.string().datetime({ offset: true }).nullable(),
    updatedOn: z.string().datetime({ offset: true }).nullable(),
  })
  .partial()
  .passthrough();
const GetDocumentTypesResponse = z
  .object({ documentTypes: z.array(DocumentTypeDto) })
  .passthrough();
const CreateDocumentTypeRequest = z
  .object({
    code: z.string(),
    name: z.string(),
    description: z.string().nullable(),
    category: z.string().nullable(),
    sortOrder: z.number().int().optional().default(0),
  })
  .passthrough();
const CreateDocumentTypeResponse = z
  .object({ id: z.string().uuid(), code: z.string(), name: z.string() })
  .passthrough();
const DocumentRequirementDto = z
  .object({
    id: z.string().uuid(),
    documentTypeId: z.string().uuid(),
    documentTypeCode: z.string(),
    documentTypeName: z.string(),
    documentTypeCategory: z.string().nullable(),
    propertyTypeCode: z.string().nullable(),
    propertyTypeName: z.string().nullable(),
    purposeCode: z.string().nullable(),
    isRequired: z.boolean(),
    isActive: z.boolean(),
    notes: z.string().nullable(),
    createdOn: z.string().datetime({ offset: true }).nullable(),
    updatedOn: z.string().datetime({ offset: true }).nullable(),
  })
  .partial()
  .passthrough();
const GetDocumentRequirementsResponse = z
  .object({ requirements: z.array(DocumentRequirementDto) })
  .passthrough();
const CreateDocumentRequirementRequest = z
  .object({
    documentTypeId: z.string().uuid(),
    propertyTypeCode: z.string().nullable(),
    purposeCode: z.string().nullable(),
    isRequired: z.boolean(),
    notes: z.string().nullable(),
  })
  .passthrough();
const CreateDocumentRequirementResponse = z.object({ id: z.string().uuid() }).passthrough();
const DocumentChecklistItemDto = z
  .object({
    documentTypeId: z.string().uuid(),
    code: z.string(),
    name: z.string(),
    category: z.string().nullable(),
    isRequired: z.boolean(),
    notes: z.string().nullable(),
  })
  .partial()
  .passthrough();
const PropertyTypeDocumentGroupDto = z
  .object({
    propertyTypeCode: z.string(),
    propertyTypeName: z.string(),
    documents: z.array(z.unknown()),
  })
  .passthrough();
const GetDocumentChecklistResponse = z
  .object({
    applicationDocuments: z.array(DocumentChecklistItemDto),
    propertyTypeGroups: z.array(PropertyTypeDocumentGroupDto),
  })
  .passthrough();
const ConstructionWorkItemDto = z
  .object({
    id: z.string().uuid(),
    code: z.string(),
    nameTh: z.string(),
    nameEn: z.string(),
    displayOrder: z.number().int(),
  })
  .passthrough();
const ConstructionWorkGroupDto = z
  .object({
    id: z.string().uuid(),
    code: z.string(),
    nameTh: z.string(),
    nameEn: z.string(),
    displayOrder: z.number().int(),
    items: z.array(ConstructionWorkItemDto),
  })
  .passthrough();
const AddressDto3 = z
  .object({
    provinceCode: z.string(),
    provinceName: z.string(),
    provinceNameEn: z.string(),
    districtCode: z.string(),
    districtName: z.string(),
    districtNameEn: z.string(),
    subDistrictCode: z.string(),
    subDistrictName: z.string(),
    subDistrictNameEn: z.string(),
    postcode: z.string(),
  })
  .passthrough();
const DocumentLink = z
  .object({
    entityType: z.string(),
    entityId: z.string().uuid(),
    documentId: z.string().uuid(),
    isUnlink: z.boolean(),
  })
  .partial()
  .passthrough();
const Input = z
  .object({ sessionId: z.string(), documentLinks: z.array(DocumentLink) })
  .passthrough();
const CreateUploadSessionResponse = z
  .object({ sessionId: z.string().uuid(), expiresAt: z.string().datetime({ offset: true }) })
  .passthrough();
const UploadDocumentResponse = z
  .object({
    documentId: z.string().uuid(),
    fileName: z.string(),
    fileExtension: z.string(),
    fileSize: z.number().int(),
    mimeType: z.string(),
    storageUrl: z.string(),
    documentType: z.string(),
    documentCategory: z.string(),
    description: z.string().nullable(),
    uploadedBy: z.string(),
    uploadedByName: z.string(),
    uploadedAt: z.string().datetime({ offset: true }),
  })
  .passthrough();
const TaskDto = z
  .object({
    id: z.string().uuid(),
    appraisalNumber: z.string().nullable(),
    customerName: z.string().nullable(),
    taskType: z.string().nullable(),
    taskDescription: z.string().nullable(),
    purpose: z.string().nullable(),
    propertyType: z.string().nullable(),
    status: z.string().nullable(),
    appointmentDateTime: z.string().datetime({ offset: true }).nullable(),
    assigneeUserId: z.string().nullable(),
    requestedAt: z.string().datetime({ offset: true }).nullable(),
    receivedDate: z.string().datetime({ offset: true }).nullable(),
    movement: z.string().nullable(),
    slaDays: z.number().int().nullable(),
    olaActual: z.number().int().nullable(),
    olaDiff: z.number().int().nullable(),
    priority: z.string().nullable(),
  })
  .partial()
  .passthrough();
const PaginatedResultOfTaskDto = z
  .object({
    items: z.array(TaskDto),
    count: z.number().int(),
    pageNumber: z.number().int(),
    pageSize: z.number().int(),
  })
  .passthrough();
const GetTasksResponse = z.object({ result: PaginatedResultOfTaskDto }).passthrough();
const GetMyTasksResponse = z.object({ result: PaginatedResultOfTaskDto }).passthrough();
const AssignmentOverrideRequest = z
  .object({
    runtimeAssignee: z.string().nullable(),
    runtimeAssigneeGroup: z.string().nullable(),
    runtimeAssignmentStrategies: z.array(z.string()).nullable(),
    overrideReason: z.string().nullable(),
    overrideProperties: z.object({}).partial().passthrough().nullable(),
  })
  .partial()
  .passthrough();
const StartWorkflowRequest = z
  .object({
    workflowDefinitionId: z.string().uuid(),
    instanceName: z.string(),
    startedBy: z.string(),
    initialVariables: z.object({}).partial().passthrough().nullable(),
    correlationId: z.string().nullable(),
    assignmentOverrides: z.record(AssignmentOverrideRequest).nullable(),
  })
  .partial()
  .passthrough();
const ActivityPosition = z.object({ x: z.number(), y: z.number() }).partial().passthrough();
const ActivityDefinition = z
  .object({
    id: z.string(),
    name: z.string(),
    type: z.string(),
    description: z.string(),
    properties: z.object({}).partial().passthrough(),
    position: ActivityPosition,
    requiredRoles: z.array(z.string()),
    timeoutDuration: z
      .string()
      .regex(/^-?(\d+\.)?\d{2}:\d{2}:\d{2}(\.\d{1,7})?$/)
      .nullable(),
    isStartActivity: z.boolean(),
    isEndActivity: z.boolean(),
  })
  .partial()
  .passthrough();
const TransitionType = z.unknown();
const TransitionDefinition = z
  .object({
    id: z.string(),
    from: z.string(),
    to: z.string(),
    condition: z.string().nullable(),
    properties: z.object({}).partial().passthrough(),
    type: TransitionType,
  })
  .partial()
  .passthrough();
const WorkflowMetadata = z
  .object({
    author: z.string(),
    createdDate: z.string().datetime({ offset: true }),
    version: z.string(),
    tags: z.array(z.string()),
    customProperties: z.object({}).partial().passthrough(),
  })
  .partial()
  .passthrough();
const WorkflowSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    category: z.string(),
    activities: z.array(ActivityDefinition),
    transitions: z.array(TransitionDefinition),
    variables: z.object({}).partial().passthrough(),
    metadata: WorkflowMetadata,
  })
  .partial()
  .passthrough();
const CreateWorkflowDefinitionRequest = z
  .object({
    name: z.string(),
    description: z.string(),
    category: z.string(),
    workflowSchema: WorkflowSchema,
    createdBy: z.string(),
  })
  .partial()
  .passthrough();
const CompleteActivityRequest = z
  .object({
    completedBy: z.string(),
    input: z.object({}).partial().passthrough(),
    nextAssignmentOverrides: z.record(AssignmentOverrideRequest).nullable(),
  })
  .partial()
  .passthrough();
const UpdateCollateralEngagementRequest = z
  .object({ reqId: z.number().int().nullable() })
  .passthrough();
const UpdateCollateralEngagementResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const CollateralPropertyDto = z
  .object({
    name: z.string().nullable(),
    brand: z.string().nullable(),
    model: z.string().nullable(),
    energyUse: z.string().nullable(),
  })
  .passthrough();
const CollateralDetailDto = z
  .object({
    engineNo: z.string().nullable(),
    registrationNo: z.string().nullable(),
    yearOfManufacture: z.number().int().nullable(),
    countryOfManufacture: z.string().nullable(),
    purchaseDate: z.string().datetime({ offset: true }).nullable(),
    purchasePrice: z.number().nullable(),
  })
  .passthrough();
const CollateralSizeDto = z
  .object({
    capacity: z.string().nullable(),
    width: z.number().nullable(),
    length: z.number().nullable(),
    height: z.number().nullable(),
  })
  .passthrough();
const CollateralMachineDto = z
  .object({
    collateralMachineProperty: CollateralPropertyDto,
    collateralMachineDetail: CollateralDetailDto,
    collateralMachineSize: CollateralSizeDto,
    chassisNo: z.string(),
  })
  .passthrough();
const CollateralVehicleDto = z
  .object({
    collateralVehicleProperty: CollateralPropertyDto,
    collateralVehicleDetail: CollateralDetailDto,
    collateralVehicleSize: CollateralSizeDto,
    chassisNo: z.string(),
  })
  .passthrough();
const CollateralVesselDto = z
  .object({
    collateralVesselProperty: CollateralPropertyDto,
    collateralVesselDetail: CollateralDetailDto,
    collateralVesselSize: CollateralSizeDto,
  })
  .passthrough();
const CoordinateDto = z.object({ latitude: z.number(), longitude: z.number() }).passthrough();
const CollateralLocationDto = z
  .object({
    subDistrict: z.string(),
    district: z.string(),
    province: z.string(),
    landOffice: z.string(),
  })
  .passthrough();
const CollateralLandDto = z
  .object({
    coordinate: CoordinateDto,
    collateralLocation: CollateralLocationDto,
    landDesc: z.string(),
  })
  .passthrough();
const CollateralBuildingDto = z
  .object({
    buildingNo: z.string(),
    modelName: z.string(),
    houseNo: z.string(),
    builtOnTitleNo: z.string(),
    owner: z.string(),
  })
  .passthrough();
const CollateralCondoDto = z
  .object({
    condoName: z.string(),
    buildingNo: z.string(),
    modelName: z.string(),
    builtOnTitleNo: z.string(),
    condoRegisNo: z.string(),
    roomNo: z.string(),
    floorNo: z.number().int(),
    usableArea: z.number(),
    collateralLocation: CollateralLocationDto,
    coordinate: CoordinateDto,
    owner: z.string(),
  })
  .passthrough();
const LandTitleDocumentDetailDto = z
  .object({
    titleNo: z.string(),
    bookNo: z.string(),
    pageNo: z.string(),
    landNo: z.string(),
    surveyNo: z.string(),
    sheetNo: z.string().nullable(),
  })
  .passthrough();
const LandTitleAreaDto = z
  .object({
    rai: z.number().nullable(),
    ngan: z.number().nullable(),
    wa: z.number().nullable(),
    totalAreaInSqWa: z.number().nullable(),
  })
  .passthrough();
const LandTitleDto = z
  .object({
    id: z.number().int(),
    seqNo: z.number().int(),
    landTitleDocumentDetail: LandTitleDocumentDetailDto,
    landTitleArea: LandTitleAreaDto,
    documentType: z.string(),
    rawang: z.string(),
    aerialPhotoNo: z.string().nullable(),
    boundaryMarker: z.string().nullable(),
    boundaryMarkerOther: z.string().nullable(),
    docValidate: z.string(),
    pricePerSquareWa: z.number().nullable(),
    governmentPrice: z.number().nullable(),
  })
  .passthrough();
const UpdateCollateralRequest = z
  .object({
    collatType: z.string(),
    hostCollatId: z.number().int().nullable(),
    collateralMachine: CollateralMachineDto.nullable(),
    collateralVehicle: CollateralVehicleDto.nullable(),
    collateralVessel: CollateralVesselDto.nullable(),
    collateralLand: CollateralLandDto.nullable(),
    collateralBuilding: CollateralBuildingDto.nullable(),
    collateralCondo: CollateralCondoDto.nullable(),
    landTitles: z.array(LandTitleDto).nullable(),
  })
  .passthrough();
const UpdateCollateralResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const CollateralEngagementDto = z
  .object({
    collatId: z.number().int(),
    reqId: z.number().int(),
    linkedAt: z.string().datetime({ offset: true }).nullable(),
    unlinkedAt: z.string().datetime({ offset: true }).nullable(),
    isActive: z.boolean(),
  })
  .passthrough();
const GetCollateralByIdResponse = z
  .object({
    id: z.number().int(),
    collatType: z.string(),
    hostCollatId: z.number().int().nullable(),
    collateralMachine: CollateralMachineDto.nullable(),
    collateralVehicle: CollateralVehicleDto.nullable(),
    collateralVessel: CollateralVesselDto.nullable(),
    collateralLand: CollateralLandDto.nullable(),
    collateralBuilding: CollateralBuildingDto.nullable(),
    collateralCondo: CollateralCondoDto.nullable(),
    landTitles: z.array(LandTitleDto).nullable(),
    collateralEngagements: z.array(CollateralEngagementDto),
  })
  .passthrough();
const DeleteCollateralResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const CollateralMasterDto = z
  .object({
    collatId: z.number().int(),
    collatType: z.string(),
    hostCollatId: z.number().int().nullable(),
    collateralLand: CollateralLandDto.nullable(),
    landTitles: z.array(LandTitleDto).nullable(),
    collateralBuilding: CollateralBuildingDto.nullable(),
    collateralCondo: CollateralCondoDto.nullable(),
    collateralMachine: CollateralMachineDto.nullable(),
    collateralVehicle: CollateralVehicleDto.nullable(),
    collateralVessel: CollateralVesselDto.nullable(),
    collateralEngagements: z.array(CollateralEngagementDto),
  })
  .passthrough();
const PaginatedResultOfCollateralMasterDto = z
  .object({
    items: z.array(CollateralMasterDto),
    count: z.number().int(),
    pageNumber: z.number().int(),
    pageSize: z.number().int(),
  })
  .passthrough();
const GetCollateralResponse = z
  .object({ result: PaginatedResultOfCollateralMasterDto })
  .passthrough();
const CreateCollateralRequest = z
  .object({
    collatType: z.string(),
    collateralLand: CollateralLandDto.nullable(),
    landTitles: z.array(LandTitleDto).nullable(),
    collateralBuilding: CollateralBuildingDto.nullable(),
    collateralCondo: CollateralCondoDto.nullable(),
    collateralMachine: CollateralMachineDto.nullable(),
    collateralVehicle: CollateralVehicleDto.nullable(),
    collateralVessel: CollateralVesselDto.nullable(),
    reqId: z.number().int(),
  })
  .passthrough();
const CreateCollateralResponse = z.object({ id: z.number().int() }).passthrough();
const QuotationDto = z
  .object({
    id: z.string().uuid(),
    quotationNumber: z.string(),
    requestDate: z.string().datetime({ offset: true }),
    dueDate: z.string().datetime({ offset: true }),
    status: z.string(),
    requestedByName: z.string(),
    totalAppraisals: z.number().int(),
    totalCompaniesInvited: z.number().int(),
    totalQuotationsReceived: z.number().int(),
  })
  .passthrough();
const PaginatedResultOfQuotationDto = z
  .object({
    items: z.array(QuotationDto),
    count: z.number().int(),
    pageNumber: z.number().int(),
    pageSize: z.number().int(),
  })
  .passthrough();
const GetQuotationsResponse = z.object({ quotations: PaginatedResultOfQuotationDto }).passthrough();
const CreateQuotationRequest = z
  .object({
    dueDate: z.string().datetime({ offset: true }),
    requestedBy: z.string().uuid(),
    requestedByName: z.string(),
    description: z.string().nullish().default(null),
    specialRequirements: z.string().nullish().default(null),
  })
  .passthrough();
const CreateQuotationResponse = z.object({ id: z.string().uuid() }).passthrough();
const GetQuotationByIdResponse = z
  .object({
    id: z.string().uuid(),
    quotationNumber: z.string(),
    requestDate: z.string().datetime({ offset: true }),
    dueDate: z.string().datetime({ offset: true }),
    status: z.string(),
    requestedBy: z.string().uuid(),
    requestedByName: z.string(),
    description: z.string().nullable(),
    specialRequirements: z.string().nullable(),
    totalAppraisals: z.number().int(),
    totalCompaniesInvited: z.number().int(),
    totalQuotationsReceived: z.number().int(),
    selectedCompanyId: z.string().uuid().nullable(),
    selectedQuotationId: z.string().uuid().nullable(),
    selectedAt: z.string().datetime({ offset: true }).nullable(),
    selectionReason: z.string().nullable(),
  })
  .passthrough();
const UpdatePricingAnalysisRequest = z
  .object({
    marketValue: z.number().nullable(),
    appraisedValue: z.number().nullable(),
    forcedSaleValue: z.number().nullable(),
    useSystemCalc: z.boolean().nullable(),
  })
  .passthrough();
const UpdatePricingAnalysisResponse = z.object({ id: z.string().uuid() }).passthrough();
const MethodDto = z
  .object({
    id: z.string().uuid(),
    methodType: z.string(),
    methodValue: z.number().nullable(),
    isSelected: z.boolean(),
    comparativeAnalysisTemplateId: z.string().uuid().nullable(),
    valuePerUnit: z.number().nullish(),
    unitType: z.string().nullish(),
    landArea: z.number().nullish(),
    landValue: z.number().nullish(),
    buildingValue: z.number().nullish(),
    indicatedValue: z.number().nullish(),
  })
  .passthrough();
const ApproachDto = z
  .object({
    id: z.string().uuid(),
    approachType: z.string(),
    isSelected: z.boolean(),
    methods: z.array(MethodDto),
  })
  .passthrough();
const PricingAnalysisDocumentDto = z
  .object({
    id: z.string().uuid(),
    documentId: z.string().uuid().nullable(),
    fileName: z.string().nullable(),
    filePath: z.string().nullable(),
    uploadedBy: z.string().nullable(),
    uploadedByName: z.string().nullable(),
    uploadedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const GetPricingAnalysisResponse = z
  .object({
    id: z.string().uuid(),
    propertyGroupId: z.string().uuid(),
    status: z.string(),
    finalMarketValue: z.number().nullable(),
    finalAppraisedValue: z.number().nullable(),
    finalForcedSaleValue: z.number().nullable(),
    valuationDate: z.string().datetime({ offset: true }).nullable(),
    useSystemCalc: z.boolean(),
    approaches: z.array(ApproachDto),
    documents: z.array(PricingAnalysisDocumentDto),
    remark: z.string().nullable(),
    landAreaInSqWa: z.number().nullish(),
    buildingValue: z.number().nullish(),
  })
  .passthrough();
const SetManualCostBreakdownRequest = z
  .object({
    landRatePerSqWa: z.number().nullable().default(null),
    indicatedValue: z.number().nullable().default(null),
    buildingValue: z.number().nullable().default(null),
  })
  .partial()
  .passthrough();
const SetManualCostBreakdownResponse = z
  .object({
    methodId: z.string().uuid(),
    finalValueId: z.string().uuid().nullable(),
    landRatePerSqWa: z.number().nullish(),
    landArea: z.number().nullish(),
    landValue: z.number().nullish(),
    buildingValue: z.number().nullish(),
    computedTotal: z.number(),
    indicatedValue: z.number().nullish(),
    methodValue: z.number().nullish(),
    approachValue: z.number().nullish(),
    finalAppraisedValue: z.number().nullish(),
  })
  .passthrough();
const UpdateMethodRequest = z
  .object({
    methodValue: z.number().nullable().default(null),
    valuePerUnit: z.number().nullable().default(null),
    unitType: z.string().nullable().default(null),
  })
  .partial()
  .passthrough();
const UpdateMethodResponse = z
  .object({
    id: z.string().uuid(),
    methodType: z.string(),
    methodValue: z.number().nullable(),
    valuePerUnit: z.number().nullable(),
    unitType: z.string().nullable(),
    status: z.string(),
    approachValue: z.number().nullable(),
    finalAppraisedValue: z.number().nullable(),
  })
  .passthrough();
const UpdateFinalValueRequest = z
  .object({
    finalValue: z.number(),
    includeLandArea: z.boolean().nullish().default(null),
    landArea: z.number().nullish().default(null),
    indicatedValue: z.number().nullish().default(null),
    appraisalPriceRounded: z.number().nullish().default(null),
    priceDifferentiate: z.number().nullish().default(null),
    hasBuildingValue: z.boolean().nullish().default(null),
    buildingValue: z.number().nullish().default(null),
    appraisalPriceWithBuilding: z.number().nullish().default(null),
    appraisalPriceWithBuildingRounded: z.number().nullish().default(null),
  })
  .passthrough();
const UpdateFinalValueResponse = z
  .object({
    finalValueId: z.string().uuid(),
    finalValue: z.number(),
    includeLandArea: z.boolean(),
    landArea: z.number().nullable(),
    indicatedValue: z.number().nullable(),
    appraisalPriceRounded: z.number().nullable(),
    priceDifferentiate: z.number().nullable(),
    hasBuildingValue: z.boolean(),
    buildingValue: z.number().nullable(),
    appraisalPriceWithBuilding: z.number().nullable(),
    appraisalPriceWithBuildingRounded: z.number().nullable(),
  })
  .passthrough();
const UpdateFactorScoreRequest = z
  .object({
    subjectValue: z.string().nullable().default(null),
    subjectScore: z.number().nullable().default(null),
    comparableValue: z.string().nullable().default(null),
    comparableScore: z.number().nullable().default(null),
    factorWeight: z.number().nullable().default(null),
    adjustmentPct: z.number().nullable().default(null),
    remarks: z.string().nullable().default(null),
  })
  .partial()
  .passthrough();
const UpdateFactorScoreResponse = z
  .object({
    factorScoreId: z.string().uuid(),
    factorId: z.string().uuid(),
    factorWeight: z.number(),
    subjectValue: z.string().nullable(),
    subjectScore: z.number().nullable(),
    comparableValue: z.string().nullable(),
    comparableScore: z.number().nullable(),
    scoreDifference: z.number().nullable(),
    weightedScore: z.number().nullable(),
    adjustmentPct: z.number().nullable(),
  })
  .passthrough();
const DeleteFactorScoreResponse = z.object({ success: z.boolean() }).passthrough();
const UpdateComparableLinkRequest = z
  .object({
    weight: z.number().nullable().default(null),
    displaySequence: z.number().int().nullable().default(null),
  })
  .partial()
  .passthrough();
const UpdateComparableLinkResponse = z
  .object({
    linkId: z.string().uuid(),
    weight: z.number().nullable(),
    displaySequence: z.number().int(),
  })
  .passthrough();
const UpdateCalculationRequest = z
  .object({
    offeringPrice: z.number().nullable().default(null),
    offeringPriceUnit: z.string().nullable().default(null),
    adjustOfferPricePct: z.number().nullable().default(null),
    adjustOfferPriceAmt: z.number().nullable().default(null),
    sellingPrice: z.number().nullable().default(null),
    sellingPriceUnit: z.string().nullable().default(null),
    buySellYear: z.number().int().nullable().default(null),
    buySellMonth: z.number().int().nullable().default(null),
    adjustedPeriodPct: z.number().nullable().default(null),
    cumulativeAdjPeriod: z.number().nullable().default(null),
    totalInitialPrice: z.number().nullable().default(null),
    landAreaDeficient: z.number().nullable().default(null),
    landAreaDeficientUnit: z.string().nullable().default(null),
    landPrice: z.number().nullable().default(null),
    landValueAdjustment: z.number().nullable().default(null),
    usableAreaDeficient: z.number().nullable().default(null),
    usableAreaDeficientUnit: z.string().nullable().default(null),
    usableAreaPrice: z.number().nullable().default(null),
    buildingValueAdjustment: z.number().nullable().default(null),
    totalFactorDiffPct: z.number().nullable().default(null),
    totalFactorDiffAmt: z.number().nullable().default(null),
    totalAdjustedValue: z.number().nullable().default(null),
    weight: z.number().nullable().default(null),
  })
  .partial()
  .passthrough();
const UpdateCalculationResponse = z.object({ calculationId: z.string().uuid() }).passthrough();
const UpdateApproachRequest = z
  .object({
    approachValue: z.number().nullable().default(null),
    weight: z.number().nullable().default(null),
  })
  .partial()
  .passthrough();
const UpdateApproachResponse = z
  .object({
    id: z.string().uuid(),
    approachType: z.string(),
    approachValue: z.number().nullable(),
    weight: z.number().nullable(),
    status: z.string(),
    finalAppraisedValue: z.number().nullable(),
  })
  .passthrough();
const StartPricingAnalysisResponse = z
  .object({ id: z.string().uuid(), status: z.string() })
  .passthrough();
const SetFinalValueRequest = z
  .object({
    finalValue: z.number(),
    includeLandArea: z.boolean().nullish().default(null),
    landArea: z.number().nullish().default(null),
    indicatedValue: z.number().nullish().default(null),
    appraisalPriceRounded: z.number().nullish().default(null),
    priceDifferentiate: z.number().nullish().default(null),
    hasBuildingValue: z.boolean().nullish().default(null),
    buildingValue: z.number().nullish().default(null),
    appraisalPriceWithBuilding: z.number().nullish().default(null),
    appraisalPriceWithBuildingRounded: z.number().nullish().default(null),
  })
  .passthrough();
const SetFinalValueResponse = z
  .object({
    finalValueId: z.string().uuid(),
    finalValue: z.number(),
    includeLandArea: z.boolean(),
    landArea: z.number().nullable(),
    indicatedValue: z.number().nullable(),
    appraisalPriceRounded: z.number().nullable(),
    priceDifferentiate: z.number().nullable(),
    hasBuildingValue: z.boolean(),
    buildingValue: z.number().nullable(),
    appraisalPriceWithBuilding: z.number().nullable(),
    appraisalPriceWithBuildingRounded: z.number().nullable(),
  })
  .passthrough();
const UpdateRemarkRequest = z
  .object({
    remark: z.string(),
  })
  .passthrough();
const UpdateRemarkResponse = z
  .object({
    id: z.string().uuid(),
    remark: z.string(),
  })
  .passthrough();
const SelectMethodResponse = z
  .object({
    id: z.string().uuid(),
    methodType: z.string(),
    finalAppraisedValue: z.number().nullable(),
  })
  .passthrough();
const ComparativeFactorInput = z
  .object({
    id: z.string().uuid().nullable(),
    factorId: z.string().uuid(),
    displaySequence: z.number().int(),
    isSelectedForScoring: z.boolean(),
    remarks: z.string().nullish().default(null),
  })
  .passthrough();
const FactorScoreInput = z
  .object({
    id: z.string().uuid().nullable(),
    factorId: z.string().uuid(),
    marketComparableId: z.string().uuid().nullable(),
    factorWeight: z.number(),
    displaySequence: z.number().int(),
    value: z.string().nullish().default(null),
    score: z.number().nullish().default(null),
    intensity: z.number().nullish().default(null),
    adjustmentPct: z.number().nullish().default(null),
    adjustmentAmt: z.number().nullish().default(null),
    comparisonResult: z.string().nullish().default(null),
    remarks: z.string().nullish().default(null),
  })
  .passthrough();
const CalculationInput = z
  .object({
    marketComparableId: z.string().uuid(),
    offeringPrice: z.number().nullish().default(null),
    offeringPriceUnit: z.string().nullish().default(null),
    adjustOfferPricePct: z.number().nullish().default(null),
    adjustOfferPriceAmt: z.number().nullish().default(null),
    sellingPrice: z.number().nullish().default(null),
    sellingPriceUnit: z.string().nullish().default(null),
    buySellYear: z.number().int().nullish().default(null),
    buySellMonth: z.number().int().nullish().default(null),
    adjustedPeriodPct: z.number().nullish().default(null),
    cumulativeAdjPeriod: z.number().nullish().default(null),
    landAreaDeficient: z.number().nullish().default(null),
    landAreaDeficientUnit: z.string().nullish().default(null),
    landPrice: z.number().nullish().default(null),
    landValueAdjustment: z.number().nullish().default(null),
    usableAreaDeficient: z.number().nullish().default(null),
    usableAreaDeficientUnit: z.string().nullish().default(null),
    usableAreaPrice: z.number().nullish().default(null),
    buildingValueAdjustment: z.number().nullish().default(null),
    totalFactorDiffPct: z.number().nullish().default(null),
    totalFactorDiffAmt: z.number().nullish().default(null),
    totalAdjustedValue: z.number().nullish().default(null),
    weight: z.number().nullish().default(null),
    weightedAdjustedValue: z.number().nullish().default(null),
  })
  .passthrough();
const SaveComparativeAnalysisRequest = z
  .object({
    comparativeFactors: z.array(ComparativeFactorInput),
    factorScores: z.array(FactorScoreInput),
    calculations: z.array(CalculationInput),
    comparativeAnalysisTemplateId: z.string().uuid().nullish().default(null),
    appraisalValue: z.number().nullish().default(null),
    finalValueOverride: z.number().nullish().default(null),
    hasBuildingValue: z.boolean().nullish().default(null),
    buildingValue: z.number().nullish().default(null),
    indicatedValue: z.number().nullish().default(null),
    includeLandArea: z.boolean().nullish().default(null),
    landArea: z.number().nullish().default(null),
    landValue: z.number().nullish().default(null),
  })
  .passthrough();
const SaveComparativeAnalysisResponse = z
  .object({
    pricingAnalysisId: z.string().uuid(),
    methodId: z.string().uuid(),
    comparativeFactorsCount: z.number().int(),
    factorScoresCount: z.number().int(),
    calculationsCount: z.number().int(),
    success: z.boolean(),
  })
  .passthrough();
const ResetPricingMethodResult = z
  .object({ methodId: z.string().uuid(), success: z.boolean() })
  .passthrough();
const RemoveMethodResult = z
  .object({ methodId: z.string().uuid(), success: z.boolean() })
  .passthrough();
const RecalculateFactorsResponse = z
  .object({ pricingCalculationId: z.string().uuid(), totalFactorDiffPct: z.number().nullable() })
  .passthrough();
const LinkComparableRequest = z
  .object({
    marketComparableId: z.string().uuid(),
    displaySequence: z.number().int(),
    weight: z.number().nullish().default(null),
  })
  .passthrough();
const LinkComparableResponse = z
  .object({
    linkId: z.string().uuid(),
    calculationId: z.string().uuid(),
    offerPrice: z.number().nullable(),
    offerPriceAdjustmentPercent: z.number().nullable(),
    offerPriceAdjustmentAmount: z.number().nullable(),
    salePrice: z.number().nullable(),
    saleDate: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const GetPricingAnalysisByGroupResponse = z
  .object({
    id: z.string().uuid().nullable(),
    propertyGroupId: z.string().uuid().nullable(),
    status: z.string().nullable(),
    finalMarketValue: z.number().nullable(),
    finalAppraisedValue: z.number().nullable(),
    finalForcedSaleValue: z.number().nullable(),
    valuationDate: z.string().datetime({ offset: true }).nullable(),
    useSystemCalc: z.boolean().nullable(),
  })
  .passthrough();
const CreatePricingAnalysisResponse = z
  .object({ id: z.string().uuid(), status: z.string() })
  .passthrough();
const LinkedComparableDto = z
  .object({
    linkId: z.string().uuid(),
    marketComparableId: z.string().uuid(),
    displaySequence: z.number().int(),
    comparableName: z.string().nullable(),
    comparableCode: z.string().nullable(),
  })
  .passthrough();
const ComparativeFactorDto = z
  .object({
    id: z.string().uuid(),
    factorId: z.string().uuid(),
    factorName: z.string().nullable(),
    factorCode: z.string().nullable(),
    displaySequence: z.number().int(),
    isSelectedForScoring: z.boolean(),
    remarks: z.string().nullable(),
  })
  .passthrough();
const FactorScoreDto = z
  .object({
    id: z.string().uuid(),
    factorId: z.string().uuid(),
    factorName: z.string().nullable(),
    marketComparableId: z.string().uuid().nullable(),
    comparableName: z.string().nullable(),
    factorWeight: z.number(),
    displaySequence: z.number().int(),
    value: z.string().nullable(),
    score: z.number().nullable(),
    weightedScore: z.number().nullable(),
    intensity: z.number().nullable(),
    adjustmentPct: z.number().nullable(),
    adjustmentAmt: z.number().nullable(),
    comparisonResult: z.string().nullable(),
    remarks: z.string().nullable(),
  })
  .passthrough();
const CalculationDto = z
  .object({
    id: z.string().uuid(),
    marketComparableId: z.string().uuid(),
    comparableName: z.string().nullable(),
    offeringPrice: z.number().nullable(),
    offeringPriceUnit: z.string().nullable(),
    adjustOfferPricePct: z.number().nullable(),
    adjustOfferPriceAmt: z.number().nullable(),
    sellingPrice: z.number().nullable(),
    sellingPriceUnit: z.string().nullable(),
    buySellYear: z.number().int().nullable(),
    buySellMonth: z.number().int().nullable(),
    adjustedPeriodPct: z.number().nullable(),
    cumulativeAdjPeriod: z.number().nullable(),
    landAreaDeficient: z.number().nullable(),
    landAreaDeficientUnit: z.string().nullable(),
    landPrice: z.number().nullable(),
    landValueAdjustment: z.number().nullable(),
    usableAreaDeficient: z.number().nullable(),
    usableAreaDeficientUnit: z.string().nullable(),
    usableAreaPrice: z.number().nullable(),
    buildingValueAdjustment: z.number().nullable(),
    totalFactorDiffPct: z.number().nullable(),
    totalFactorDiffAmt: z.number().nullable(),
    totalAdjustedValue: z.number().nullable(),
    weight: z.number().nullable(),
    weightedAdjustedValue: z.number().nullable(),
  })
  .passthrough();
const RsqResultDto = z
  .object({
    id: z.string().uuid(),
    coefficientOfDecision: z.number().nullable(),
    standardError: z.number().nullable(),
    intersectionPoint: z.number().nullable(),
    slope: z.number().nullable(),
    rsqFinalValue: z.number().nullable(),
    lowestEstimate: z.number().nullable(),
    highestEstimate: z.number().nullable(),
  })
  .passthrough();
const GetComparativeFactorsResponse = z
  .object({
    pricingAnalysisId: z.string().uuid(),
    methodId: z.string().uuid(),
    methodType: z.string(),
    comparativeAnalysisTemplateId: z.string().uuid().nullable(),
    methodValue: z.number().nullable(),
    finalValueOverride: z.number().nullable().optional(),
    linkedComparables: z.array(LinkedComparableDto),
    comparativeFactors: z.array(ComparativeFactorDto),
    factorScores: z.array(FactorScoreDto),
    calculations: z.array(CalculationDto),
    rsqResult: RsqResultDto.nullish().default(null),
  })
  .passthrough();
const CompletePricingAnalysisRequest = z
  .object({
    marketValue: z.number(),
    appraisedValue: z.number(),
    forcedSaleValue: z.number().nullable(),
  })
  .passthrough();
const CompletePricingAnalysisResponse = z
  .object({
    id: z.string().uuid(),
    status: z.string(),
    valuationDate: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const AddMethodRequest = z
  .object({ methodType: z.string(), status: z.string().nullish().default(null) })
  .passthrough();
const AddMethodResponse = z
  .object({ id: z.string().uuid(), methodType: z.string(), status: z.string() })
  .passthrough();
const AddFactorScoreRequest = z
  .object({
    factorId: z.string().uuid(),
    factorWeight: z.number(),
    subjectValue: z.string().nullish().default(null),
    subjectScore: z.number().nullish().default(null),
    comparableValue: z.string().nullish().default(null),
    comparableScore: z.number().nullish().default(null),
    adjustmentPct: z.number().nullish().default(null),
    remarks: z.string().nullish().default(null),
  })
  .passthrough();
const AddFactorScoreResponse = z
  .object({
    factorScoreId: z.string().uuid(),
    factorId: z.string().uuid(),
    factorWeight: z.number(),
    subjectValue: z.string().nullable(),
    subjectScore: z.number().nullable(),
    comparableValue: z.string().nullable(),
    comparableScore: z.number().nullable(),
    scoreDifference: z.number().nullable(),
    weightedScore: z.number().nullable(),
    adjustmentPct: z.number().nullable(),
    displaySequence: z.number().int(),
  })
  .passthrough();
const AddCalculationRequest = z.object({ marketComparableId: z.string().uuid() }).passthrough();
const AddCalculationResponse = z.object({ calculationId: z.string().uuid() }).passthrough();
const AddApproachRequest = z
  .object({ approachType: z.string(), weight: z.number().nullish().default(null) })
  .passthrough();
const AddApproachResponse = z
  .object({
    id: z.string().uuid(),
    approachType: z.string(),
    weight: z.number().nullable(),
    status: z.string(),
  })
  .passthrough();
const UpdateMarketComparableTemplateRequest = z
  .object({
    templateCode: z.string(),
    templateName: z.string(),
    propertyType: z.string(),
    description: z.string().nullable(),
  })
  .passthrough();
const UpdateMarketComparableTemplateResponse = z.object({ id: z.string().uuid() }).passthrough();
const FactorTranslationDto = z
  .object({ language: z.string(), factorName: z.string() })
  .passthrough();
const TemplateFactorDto = z
  .object({
    templateFactorId: z.string().uuid(),
    factorId: z.string().uuid(),
    factorCode: z.string(),
    fieldName: z.string(),
    dataType: z.string(),
    fieldLength: z.number().int().nullable(),
    fieldDecimal: z.number().int().nullable(),
    parameterGroup: z.string().nullable(),
    displaySequence: z.number().int(),
    isMandatory: z.boolean(),
    isActive: z.boolean(),
    translations: z.array(FactorTranslationDto),
  })
  .passthrough();
const MarketComparableTemplateDetailDto = z
  .object({
    id: z.string().uuid(),
    templateCode: z.string(),
    templateName: z.string(),
    propertyType: z.string(),
    description: z.string().nullable(),
    isActive: z.boolean(),
    factors: z.array(TemplateFactorDto),
    createdOn: z.string().datetime({ offset: true }).nullable(),
    updatedOn: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const GetMarketComparableTemplateByIdResponse = z
  .object({ template: MarketComparableTemplateDetailDto })
  .passthrough();
const MarketComparableTemplateDto = z
  .object({
    id: z.string().uuid(),
    templateCode: z.string(),
    templateName: z.string(),
    propertyType: z.string(),
    description: z.string().nullable(),
    isActive: z.boolean(),
    createdOn: z.string().datetime({ offset: true }).nullable(),
    updatedOn: z.string().datetime({ offset: true }).nullable(),
    factorCount: z.number().int(),
  })
  .passthrough();
const GetMarketComparableTemplatesResponse = z
  .object({ templates: z.array(MarketComparableTemplateDto) })
  .passthrough();
const CreateMarketComparableTemplateRequest = z
  .object({
    templateCode: z.string(),
    templateName: z.string(),
    propertyType: z.string(),
    description: z.string().nullable(),
  })
  .passthrough();
const CreateMarketComparableTemplateResponse = z.object({ id: z.string().uuid() }).passthrough();
const AddFactorToTemplateRequest = z
  .object({
    factorId: z.string().uuid(),
    displaySequence: z.number().int(),
    isMandatory: z.boolean(),
  })
  .passthrough();
const AddFactorToTemplateResponse = z.object({ templateFactorId: z.string().uuid() }).passthrough();
const UpdateMarketComparableRequest = z
  .object({
    propertyType: z.string(),
    surveyName: z.string(),
    infoDateTime: z.string().datetime({ offset: true }).nullish().default(null),
    sourceInfo: z.string().nullish().default(null),
    notes: z.string().nullish().default(null),
    templateId: z.string().uuid().nullish().default(null),
    offerPrice: z.number().nullish().default(null),
    offerPriceAdjustmentPercent: z.number().nullish().default(null),
    offerPriceAdjustmentAmount: z.number().nullish().default(null),
    salePrice: z.number().nullish().default(null),
    saleDate: z.string().datetime({ offset: true }).nullish().default(null),
    offerPriceUnit: z.string().nullish().default(null),
    salePriceUnit: z.string().nullish().default(null),
    latitude: z.number().nullish().default(null),
    longitude: z.number().nullish().default(null),
  })
  .passthrough();
const UpdateMarketComparableResponse = z.object({ success: z.boolean() }).passthrough();
const FactorDataType = z.unknown();
const FactorDataDto = z
  .object({
    id: z.string().uuid(),
    factorId: z.string().uuid(),
    factorCode: z.string(),
    fieldName: z.string(),
    dataType: FactorDataType,
    fieldLength: z.number().int().nullable(),
    fieldDecimal: z.number().int().nullable(),
    parameterGroup: z.string().nullable(),
    value: z.string().nullable(),
    otherRemarks: z.string().nullable(),
    translations: z.array(FactorTranslationDto),
  })
  .partial()
  .passthrough();
const ImageDto = z
  .object({
    id: z.string().uuid(),
    galleryPhotoId: z.string().uuid(),
    displaySequence: z.number().int(),
    title: z.string().nullable(),
    description: z.string().nullable(),
  })
  .partial()
  .passthrough();
const MarketComparableDetailDto = z
  .object({
    id: z.string().uuid(),
    comparableNumber: z.string(),
    propertyType: z.string(),
    surveyName: z.string(),
    infoDateTime: z.string().datetime({ offset: true }).nullable(),
    sourceInfo: z.string().nullable(),
    offerPrice: z.number().nullable(),
    offerPriceAdjustmentPercent: z.number().nullable(),
    offerPriceAdjustmentAmount: z.number().nullable(),
    salePrice: z.number().nullable(),
    saleDate: z.string().datetime({ offset: true }).nullable(),
    offerPriceUnit: z.string().nullable(),
    salePriceUnit: z.string().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    notes: z.string().nullable(),
    templateId: z.string().uuid().nullable(),
    createdOn: z.string().datetime({ offset: true }).nullable(),
    createdBy: z.string().nullable(),
    updatedOn: z.string().datetime({ offset: true }).nullable(),
    updatedBy: z.string().nullable(),
    factorData: z.array(FactorDataDto),
    images: z.array(ImageDto),
  })
  .partial()
  .passthrough();
const GetMarketComparableByIdResponse = z
  .object({ marketComparable: MarketComparableDetailDto })
  .passthrough();
const FactorDataItem = z
  .object({
    factorId: z.string().uuid(),
    value: z.string().nullable(),
    otherRemarks: z.string().nullish().default(null),
  })
  .passthrough();
const SetMarketComparableFactorDataRequest = z
  .object({ factorData: z.array(FactorDataItem) })
  .passthrough();
const SetMarketComparableFactorDataResponse = z.object({ success: z.boolean() }).passthrough();
const MarketComparableDto = z
  .object({
    id: z.string().uuid(),
    comparableNumber: z.string(),
    propertyType: z.string(),
    surveyName: z.string(),
    infoDateTime: z.string().datetime({ offset: true }).nullable(),
    sourceInfo: z.string().nullable(),
    offerPrice: z.number().nullable(),
    offerPriceAdjustmentPercent: z.number().nullable(),
    offerPriceAdjustmentAmount: z.number().nullable(),
    salePrice: z.number().nullable(),
    saleDate: z.string().datetime({ offset: true }).nullable(),
    offerPriceUnit: z.string().nullable(),
    salePriceUnit: z.string().nullable(),
    notes: z.string().nullable(),
    createdOn: z.string().datetime({ offset: true }).nullable(),
  })
  .partial()
  .passthrough();
const PaginatedResultOfMarketComparableDto = z
  .object({
    items: z.array(MarketComparableDto),
    count: z.number().int(),
    pageNumber: z.number().int(),
    pageSize: z.number().int(),
  })
  .passthrough();
const GetMarketComparablesResponse = z
  .object({ result: PaginatedResultOfMarketComparableDto })
  .passthrough();
const CreateMarketComparableRequest = z
  .object({
    propertyType: z.string(),
    surveyName: z.string(),
    infoDateTime: z.string().datetime({ offset: true }).nullish().default(null),
    sourceInfo: z.string().nullish().default(null),
    notes: z.string().nullish().default(null),
    templateId: z.string().uuid().nullish().default(null),
    offerPrice: z.number().nullish().default(null),
    offerPriceAdjustmentPercent: z.number().nullish().default(null),
    offerPriceAdjustmentAmount: z.number().nullish().default(null),
    salePrice: z.number().nullish().default(null),
    saleDate: z.string().datetime({ offset: true }).nullish().default(null),
    offerPriceUnit: z.string().nullish().default(null),
    salePriceUnit: z.string().nullish().default(null),
    latitude: z.number().nullish().default(null),
    longitude: z.number().nullish().default(null),
  })
  .passthrough();
const CreateMarketComparableResponse = z.object({ id: z.string().uuid() }).passthrough();
const DeleteMarketComparableResponse = z.object({ isSuccess: z.boolean() }).passthrough();
const AddMarketComparableImageRequest = z
  .object({
    galleryPhotoId: z.string().uuid(),
    title: z.string().nullish().default(null),
    description: z.string().nullish().default(null),
  })
  .passthrough();
const AddMarketComparableImageResponse = z.object({ imageId: z.string().uuid() }).passthrough();
const FactorTranslationRequest = z
  .object({ language: z.string(), factorName: z.string() })
  .passthrough();
const UpdateMarketComparableFactorRequest = z
  .object({
    fieldName: z.string(),
    dataType: z.string(),
    fieldLength: z.number().int().nullable(),
    fieldDecimal: z.number().int().nullable(),
    parameterGroup: z.string().nullable(),
    translations: z.array(FactorTranslationRequest),
    isActive: z.boolean(),
  })
  .passthrough();
const UpdateMarketComparableFactorResponse = z.object({ id: z.string().uuid() }).passthrough();
const MarketComparableFactorDto = z
  .object({
    id: z.string().uuid(),
    factorCode: z.string(),
    fieldName: z.string(),
    dataType: z.string(),
    fieldLength: z.number().int().nullable(),
    fieldDecimal: z.number().int().nullable(),
    parameterGroup: z.string().nullable(),
    isActive: z.boolean(),
    translations: z.array(FactorTranslationDto),
  })
  .passthrough();
const GetMarketComparableFactorsResponse = z
  .object({ factors: z.array(MarketComparableFactorDto) })
  .passthrough();
const CreateMarketComparableFactorRequest = z
  .object({
    factorCode: z.string(),
    fieldName: z.string(),
    dataType: z.string(),
    fieldLength: z.number().int().nullable(),
    fieldDecimal: z.number().int().nullable(),
    parameterGroup: z.string().nullable(),
    translations: z.array(FactorTranslationRequest),
  })
  .passthrough();
const CreateMarketComparableFactorResponse = z.object({ id: z.string().uuid() }).passthrough();
const UpdatePaymentRequest = z
  .object({ paymentAmount: z.number(), paymentDate: z.string().datetime({ offset: true }) })
  .passthrough();
const UpdateFeeItemRequest = z
  .object({ feeCode: z.string(), feeDescription: z.string(), feeAmount: z.number() })
  .passthrough();
const UpdateFeeRequest = z.object({ feePaymentType: z.string() }).passthrough();
const RejectFeeItemRequest = z
  .object({ rejectedBy: z.string().uuid(), reason: z.string() })
  .passthrough();
const RecordPaymentRequest = z
  .object({
    paymentAmount: z.number(),
    paymentDate: z.string().datetime({ offset: true }),
    paymentMethod: z.string().nullish().default(null),
    paymentReference: z.string().nullish().default(null),
    remarks: z.string().nullish().default(null),
  })
  .passthrough();
const AppraisalFeeItemDto = z
  .object({
    id: z.string().uuid(),
    appraisalFeeId: z.string().uuid(),
    feeCode: z.string(),
    feeDescription: z.string(),
    feeAmount: z.number(),
    requiresApproval: z.boolean(),
    approvalStatus: z.string().nullable(),
    approvedBy: z.string().uuid().nullable(),
    approvedAt: z.string().datetime({ offset: true }).nullable(),
    rejectionReason: z.string().nullable(),
  })
  .partial()
  .passthrough();
const PaymentHistoryDto = z
  .object({
    id: z.string().uuid(),
    appraisalFeeId: z.string().uuid(),
    paymentAmount: z.number(),
    paymentDate: z.string().datetime({ offset: true }),
    source: z.string().optional(),
  })
  .partial()
  .passthrough();
const AppraisalFeeDto = z
  .object({
    id: z.string().uuid(),
    assignmentId: z.string().uuid(),
    appraisalId: z.string().uuid(),
    feePaymentType: z.string(),
    feeNotes: z.string(),
    totalFeeBeforeVAT: z.number(),
    vatRate: z.number(),
    vatAmount: z.number(),
    totalFeeAfterVAT: z.number(),
    bankAbsorbAmount: z.number(),
    customerPayableAmount: z.number(),
    totalPaidAmount: z.number(),
    outstandingAmount: z.number(),
    paymentStatus: z.string(),
    constructionInspectionFeeAmount: z.number().nullable(),
    hasBuildingUnderConstruction: z.boolean(),
    createdAt: z.string().datetime({ offset: true }).nullable(),
    items: z.array(AppraisalFeeItemDto),
    paymentHistory: z.array(PaymentHistoryDto),
  })
  .partial()
  .passthrough();
const GetAppraisalFeesResponse = z.object({ fees: z.array(AppraisalFeeDto) }).passthrough();
const ApproveFeeItemRequest = z.object({ approvedBy: z.string().uuid() }).passthrough();
const AddFeeItemRequest = z
  .object({ feeCode: z.string(), feeDescription: z.string(), feeAmount: z.number() })
  .passthrough();
const AddFeeItemResult = z.object({ itemId: z.string().uuid() }).passthrough();
const SaveDecisionSummaryRequest = z
  .object({
    isPriceVerified: z.boolean().nullable().default(null),
    conditionType: z.string().nullable().default(null),
    condition: z.string().nullable().default(null),
    remarkType: z.string().nullable().default(null),
    remark: z.string().nullable().default(null),
    externalAppraiserOpinionType: z.string().nullable().default(null),
    externalAppraiserOpinion: z.string().nullable().default(null),
    committeeOpinionType: z.string().nullable().default(null),
    committeeOpinion: z.string().nullable().default(null),
    internalAppraiserOpinionType: z.string().nullable().default(null),
    internalAppraiserOpinion: z.string().nullable().default(null),
    totalAppraisalPriceReview: z.number().nullable().default(null),
    additionalAssumptions: z.string().nullable().default(null),
    hasConstructionLicenseDoc: z.boolean().nullable().default(null),
    hasConstructionProgressTableDoc: z.boolean().nullable().default(null),
    hasConstructionPhotoDoc: z.boolean().nullable().default(null),
  })
  .partial()
  .passthrough();
const SaveDecisionSummaryResponse = z
  .object({
    id: z.string().uuid(),
    appraisalId: z.string().uuid(),
    isPriceVerified: z.boolean().nullable(),
    conditionType: z.string().nullable(),
    condition: z.string().nullable(),
    remarkType: z.string().nullable(),
    remark: z.string().nullable(),
    externalAppraiserOpinionType: z.string().nullable(),
    externalAppraiserOpinion: z.string().nullable(),
    committeeOpinionType: z.string().nullable(),
    committeeOpinion: z.string().nullable(),
    internalAppraiserOpinionType: z.string().nullable(),
    internalAppraiserOpinion: z.string().nullable(),
    totalAppraisalPriceReview: z.number().nullable(),
    additionalAssumptions: z.string().nullable(),
    hasConstructionLicenseDoc: z.boolean().nullable(),
    hasConstructionProgressTableDoc: z.boolean().nullable(),
    hasConstructionPhotoDoc: z.boolean().nullable(),
  })
  .passthrough();
const ApproachItem = z
  .object({
    approachType: z.string(),
    approachValue: z.number().nullable(),
    isSelected: z.boolean(),
  })
  .passthrough();
const ApproachMatrixGroup = z
  .object({
    propertyGroupId: z.string().uuid(),
    groupNumber: z.number().int(),
    groupSummaryValue: z.number().nullable(),
    approaches: z.array(ApproachItem),
  })
  .passthrough();
const GovernmentPriceRow = z
  .object({
    titleNumber: z.string().nullable(),
    areaSquareWa: z.number().nullable(),
    isMissingFromSurvey: z.boolean(),
    governmentPricePerSqWa: z.number().nullable(),
    governmentPrice: z.number().nullable(),
  })
  .passthrough();
const DecisionApprovalListItem = z
  .object({
    committeeMemberId: z.string().uuid(),
    memberName: z.string(),
    role: z.string(),
    vote: z.string().nullable(),
    voteLabel: z.string(),
    remark: z.string().nullable(),
    votedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const GetDecisionSummaryResponse = z
  .object({
    approachMatrix: z.array(ApproachMatrixGroup),
    totalAppraisalPrice: z.number(),
    forceSellingPrice: z.number(),
    buildingInsurance: z.number(),
    governmentPrices: z.array(GovernmentPriceRow),
    governmentPriceTotalArea: z.number(),
    governmentPriceAvgPerSqWa: z.number(),
    totalAppraisalPriceReview: z.number().nullable(),
    forceSellingPriceReview: z.number().nullable(),
    buildingInsuranceReview: z.number(),
    committeeName: z.string().nullable(),
    reviewStatus: z.string().nullable(),
    reviewId: z.string().uuid().nullable(),
    approvalList: z.array(DecisionApprovalListItem).nullable(),
    decisionId: z.string().uuid().nullable(),
    isPriceVerified: z.boolean().nullable(),
    conditionType: z.string().nullable(),
    condition: z.string().nullable(),
    remarkType: z.string().nullable(),
    remark: z.string().nullable(),
    externalAppraiserOpinionType: z.string().nullable(),
    externalAppraiserOpinion: z.string().nullable(),
    committeeOpinionType: z.string().nullable(),
    committeeOpinion: z.string().nullable(),
    internalAppraiserOpinionType: z.string().nullable(),
    internalAppraiserOpinion: z.string().nullable(),
    additionalAssumptions: z.string().nullable(),
    hasConstructionLicenseDoc: z.boolean().nullable(),
    hasConstructionProgressTableDoc: z.boolean().nullable(),
    hasConstructionPhotoDoc: z.boolean().nullable(),
    constructionLicenseDocAttached: z.boolean(),
    constructionProgressTableDocAttached: z.boolean(),
    constructionPhotoDocAttached: z.boolean(),
  })
  .passthrough();
const UpdateComparativeAnalysisTemplateRequest = z
  .object({
    templateName: z.string(),
    description: z.string().nullable(),
    isActive: z.boolean().nullable(),
  })
  .passthrough();
const UpdateComparativeAnalysisTemplateResponse = z
  .object({
    id: z.string().uuid(),
    templateCode: z.string(),
    templateName: z.string(),
    propertyType: z.string(),
    description: z.string().nullable(),
    isActive: z.boolean(),
  })
  .passthrough();
const TemplateFactorDto2 = z
  .object({
    id: z.string().uuid(),
    factorId: z.string().uuid(),
    displaySequence: z.number().int(),
    isMandatory: z.boolean(),
    defaultWeight: z.number().nullable(),
    defaultIntensity: z.number().nullable(),
    isCalculationFactor: z.boolean(),
  })
  .passthrough();
const GetComparativeAnalysisTemplateByIdResponse = z
  .object({
    id: z.string().uuid(),
    templateCode: z.string(),
    templateName: z.string(),
    propertyType: z.string(),
    description: z.string().nullable(),
    isActive: z.boolean(),
    comparativeFactors: z.array(TemplateFactorDto2),
    calculationFactors: z.array(z.unknown()),
  })
  .passthrough();
const TemplateDto = z
  .object({
    id: z.string().uuid(),
    templateCode: z.string(),
    templateName: z.string(),
    propertyType: z.string(),
    description: z.string().nullable(),
    isActive: z.boolean(),
    factorCount: z.number().int(),
  })
  .passthrough();
const GetComparativeAnalysisTemplatesResponse = z
  .object({ templates: z.array(TemplateDto) })
  .passthrough();
const CreateComparativeAnalysisTemplateRequest = z
  .object({
    templateCode: z.string(),
    templateName: z.string(),
    propertyType: z.string(),
    description: z.string().nullish().default(null),
  })
  .passthrough();
const CreateComparativeAnalysisTemplateResponse = z
  .object({
    templateId: z.string().uuid(),
    templateCode: z.string(),
    templateName: z.string(),
    propertyType: z.string(),
    description: z.string().nullable(),
    isActive: z.boolean(),
  })
  .passthrough();
const AddFactorToTemplateRequest2 = z
  .object({
    factorId: z.string().uuid(),
    displaySequence: z.number().int(),
    isMandatory: z.boolean().optional().default(false),
    defaultWeight: z.number().nullish().default(null),
    defaultIntensity: z.number().nullish().default(null),
    isCalculationFactor: z.boolean().optional().default(false),
  })
  .passthrough();
const AddFactorToTemplateResponse2 = z
  .object({
    templateFactorId: z.string().uuid(),
    templateId: z.string().uuid(),
    factorId: z.string().uuid(),
    displaySequence: z.number().int(),
    isMandatory: z.boolean(),
    defaultWeight: z.number().nullable(),
    defaultIntensity: z.number().nullable(),
    isCalculationFactor: z.boolean(),
  })
  .passthrough();
const SubmitVoteRequest = z
  .object({ vote: z.string(), remark: z.string().nullable() })
  .passthrough();
const SubmitVoteResponse = z
  .object({ voteId: z.string().uuid(), reviewStatus: z.string(), isAutoApproved: z.boolean() })
  .passthrough();
const ApprovalListItem = z
  .object({
    committeeMemberId: z.string().uuid(),
    memberName: z.string(),
    role: z.string(),
    vote: z.string().nullable(),
    voteLabel: z.string(),
    remark: z.string().nullable(),
    votedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const GetApprovalListResponse = z
  .object({
    committeeName: z.string().nullable(),
    reviewStatus: z.string().nullable(),
    reviewId: z.string().uuid().nullable(),
    items: z.array(ApprovalListItem),
  })
  .passthrough();
const AssignCommitteeResponse = z
  .object({ reviewId: z.string().uuid(), committeeName: z.string() })
  .passthrough();
const CommitteeDto = z
  .object({
    id: z.string().uuid(),
    committeeName: z.string(),
    committeeCode: z.string(),
    description: z.string().nullable(),
    isActive: z.boolean(),
    quorumType: z.string(),
    quorumValue: z.number().int(),
    majorityType: z.string(),
    memberCount: z.number().int(),
    conditionCount: z.number().int(),
    createdOn: z.string().datetime({ offset: true }).nullable(),
  })
  .partial()
  .passthrough();
const PaginatedResultOfCommitteeDto = z
  .object({
    items: z.array(CommitteeDto),
    count: z.number().int(),
    pageNumber: z.number().int(),
    pageSize: z.number().int(),
  })
  .passthrough();
const GetCommitteesResponse = z.object({ result: PaginatedResultOfCommitteeDto }).passthrough();
const CreateCommitteeRequest = z
  .object({
    committeeName: z.string(),
    committeeCode: z.string(),
    quorumType: z.string(),
    quorumValue: z.number().int(),
    majorityType: z.string(),
    description: z.string().nullish().default(null),
  })
  .passthrough();
const CreateCommitteeResponse = z.object({ id: z.string().uuid() }).passthrough();
const RejectAssignmentRequest = z.object({ reason: z.string() }).passthrough();
const AssignmentDto = z
  .object({
    id: z.string().uuid(),
    appraisalId: z.string().uuid(),
    assignmentType: z.string(),
    assignmentStatus: z.string(),
    assigneeUserId: z.string().nullable(),
    assigneeCompanyId: z.string().nullable(),
    internalAppraiserId: z.string().nullable(),
    assignmentMethod: z.string(),
    reassignmentNumber: z.number().int(),
    progressPercent: z.number().int(),
    assignedAt: z.string().datetime({ offset: true }),
    assignedBy: z.string(),
    startedAt: z.string().datetime({ offset: true }).nullable(),
    completedAt: z.string().datetime({ offset: true }).nullable(),
    rejectionReason: z.string().nullable(),
    cancellationReason: z.string().nullable(),
    createdAt: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const GetAssignmentsResponse = z.object({ assignments: z.array(AssignmentDto) }).passthrough();
const AssignAppraisalRequest = z
  .object({
    assignmentType: z.string(),
    assigneeUserId: z.string().nullish().default(null),
    assigneeCompanyId: z.string().nullish().default(null),
    assigneeCompanyName: z.string().nullable().optional(),
    assignmentMethod: z.string().nullish().default(null),
    internalAppraiserId: z.string().nullish().default(null),
    internalFollowupAssignmentMethod: z.string().nullish().default(null),
    assignedBy: z.string().nullish().default(null),
    workflowInstanceId: z.string().uuid(),
    // EXTO = external company engaged outside the system; routes to int-offline-book-keyin
    // so an internal appraiser can key that company's book in.
    decisionTaken: z.enum(['EXT', 'INT', 'EXTO']),
  })
  .passthrough();
const AssignAppraisalResponse = z.object({ assignmentId: z.string().uuid() }).passthrough();
const CancelAssignmentRequest = z.object({ reason: z.string() }).passthrough();
const UpdateVesselPropertyRequest = z
  .object({
    propertyName: z.string().nullable().default(null),
    vesselName: z.string().nullable().default(null),
    engineNo: z.string().nullable().default(null),
    registrationNumber: z.string().nullable().default(null),
    registrationDate: z.string().datetime({ offset: true }).nullable().default(null),
    brand: z.string().nullable().default(null),
    model: z.string().nullable().default(null),
    yearOfManufacture: z.number().int().nullable().default(null),
    placeOfManufacture: z.string().nullable().default(null),
    vesselType: z.string().nullable().default(null),
    classOfVessel: z.string().nullable().default(null),
    purchaseDate: z.string().datetime({ offset: true }).nullable().default(null),
    purchasePrice: z.number().nullable().default(null),
    engineCapacity: z.string().nullable().default(null),
    width: z.number().nullable().default(null),
    length: z.number().nullable().default(null),
    height: z.number().nullable().default(null),
    grossTonnage: z.number().nullable().default(null),
    netTonnage: z.number().nullable().default(null),
    energyUse: z.string().nullable().default(null),
    energyUseRemark: z.string().nullable().default(null),
    ownerName: z.string().nullable().default(null),
    isOwnerVerified: z.boolean().nullable().default(null),
    canUse: z.boolean().nullable().default(null),
    formerName: z.string().nullable().default(null),
    vesselCurrentName: z.string().nullable().default(null),
    location: z.string().nullable().default(null),
    conditionUse: z.string().nullable().default(null),
    vesselCondition: z.string().nullable().default(null),
    vesselAge: z.number().int().nullable().default(null),
    vesselEfficiency: z.string().nullable().default(null),
    vesselTechnology: z.string().nullable().default(null),
    usePurpose: z.string().nullable().default(null),
    vesselPart: z.string().nullable().default(null),
    remark: z.string().nullable().default(null),
    other: z.string().nullable().default(null),
    appraiserOpinion: z.string().nullable().default(null),
  })
  .partial()
  .passthrough();
const GetVesselPropertyResponse = z
  .object({
    propertyId: z.string().uuid(),
    appraisalId: z.string().uuid(),
    sequenceNumber: z.number().int(),
    propertyType: z.string(),
    description: z.string().nullable(),
    detailId: z.string().uuid(),
    propertyName: z.string().nullable(),
    vesselName: z.string().nullable(),
    engineNo: z.string().nullable(),
    registrationNumber: z.string().nullable(),
    registrationDate: z.string().datetime({ offset: true }).nullable(),
    brand: z.string().nullable(),
    model: z.string().nullable(),
    yearOfManufacture: z.number().int().nullable(),
    placeOfManufacture: z.string().nullable(),
    vesselType: z.string().nullable(),
    classOfVessel: z.string().nullable(),
    purchaseDate: z.string().datetime({ offset: true }).nullable(),
    purchasePrice: z.number().nullable(),
    engineCapacity: z.string().nullable(),
    width: z.number().nullable(),
    length: z.number().nullable(),
    height: z.number().nullable(),
    grossTonnage: z.number().nullable(),
    netTonnage: z.number().nullable(),
    energyUse: z.string().nullable(),
    energyUseRemark: z.string().nullable(),
    ownerName: z.string().nullable(),
    verifiableOwner: z.boolean(),
    canUse: z.boolean(),
    formerName: z.string().nullable(),
    vesselCurrentName: z.string().nullable(),
    location: z.string().nullable(),
    conditionUse: z.string().nullable(),
    vesselCondition: z.string().nullable(),
    vesselAge: z.number().int().nullable(),
    vesselEfficiency: z.string().nullable(),
    vesselTechnology: z.string().nullable(),
    usePurpose: z.string().nullable(),
    vesselPart: z.string().nullable(),
    remark: z.string().nullable(),
    other: z.string().nullable(),
    appraiserOpinion: z.string().nullable(),
  })
  .passthrough();
const UpdateVehiclePropertyRequest = z
  .object({
    propertyName: z.string().nullable().default(null),
    vehicleName: z.string().nullable().default(null),
    engineNo: z.string().nullable().default(null),
    chassisNo: z.string().nullable().default(null),
    registrationNumber: z.string().nullable().default(null),
    brand: z.string().nullable().default(null),
    model: z.string().nullable().default(null),
    yearOfManufacture: z.number().int().nullable().default(null),
    countryOfManufacture: z.string().nullable().default(null),
    purchaseDate: z.string().datetime({ offset: true }).nullable().default(null),
    purchasePrice: z.number().nullable().default(null),
    capacity: z.string().nullable().default(null),
    width: z.number().nullable().default(null),
    length: z.number().nullable().default(null),
    height: z.number().nullable().default(null),
    energyUse: z.string().nullable().default(null),
    energyUseRemark: z.string().nullable().default(null),
    ownerName: z.string().nullable().default(null),
    isOwnerVerified: z.boolean().nullable().default(null),
    canUse: z.boolean().nullable().default(null),
    location: z.string().nullable().default(null),
    conditionUse: z.string().nullable().default(null),
    vehicleCondition: z.string().nullable().default(null),
    vehicleAge: z.number().int().nullable().default(null),
    vehicleEfficiency: z.string().nullable().default(null),
    vehicleTechnology: z.string().nullable().default(null),
    usePurpose: z.string().nullable().default(null),
    vehiclePart: z.string().nullable().default(null),
    remark: z.string().nullable().default(null),
    other: z.string().nullable().default(null),
    appraiserOpinion: z.string().nullable().default(null),
  })
  .partial()
  .passthrough();
const GetVehiclePropertyResponse = z
  .object({
    propertyId: z.string().uuid(),
    appraisalId: z.string().uuid(),
    sequenceNumber: z.number().int(),
    propertyType: z.string(),
    description: z.string().nullable(),
    detailId: z.string().uuid(),
    propertyName: z.string().nullable(),
    vehicleName: z.string().nullable(),
    engineNo: z.string().nullable(),
    chassisNo: z.string().nullable(),
    registrationNumber: z.string().nullable(),
    brand: z.string().nullable(),
    model: z.string().nullable(),
    yearOfManufacture: z.number().int().nullable(),
    countryOfManufacture: z.string().nullable(),
    purchaseDate: z.string().datetime({ offset: true }).nullable(),
    purchasePrice: z.number().nullable(),
    capacity: z.string().nullable(),
    width: z.number().nullable(),
    length: z.number().nullable(),
    height: z.number().nullable(),
    energyUse: z.string().nullable(),
    energyUseRemark: z.string().nullable(),
    ownerName: z.string().nullable(),
    verifiableOwner: z.boolean(),
    canUse: z.boolean(),
    location: z.string().nullable(),
    conditionUse: z.string().nullable(),
    vehicleCondition: z.string().nullable(),
    vehicleAge: z.number().int().nullable(),
    vehicleEfficiency: z.string().nullable(),
    vehicleTechnology: z.string().nullable(),
    usePurpose: z.string().nullable(),
    vehiclePart: z.string().nullable(),
    remark: z.string().nullable(),
    other: z.string().nullable(),
    appraiserOpinion: z.string().nullable(),
  })
  .passthrough();
const UpdatePropertyGroupRequest = z
  .object({ groupName: z.string(), description: z.string().nullable() })
  .passthrough();
const UpdatePropertyGroupResponse = z.object({ id: z.string().uuid() }).passthrough();
const PropertyPhotoDto = z
  .object({ mappingId: z.string().uuid(), documentId: z.string().uuid(), isThumbnail: z.boolean() })
  .passthrough();
const PropertyGroupItemDto = z
  .object({
    propertyId: z.string().uuid().nullable(),
    sequenceInGroup: z.number().int().nullable(),
    propertyType: z.string().nullable(),
    appraisalDetailId: z.string().uuid().nullable(),
    propertyName: z.string().nullable(),
    area: z.number().nullable(),
    machineName: z.string().nullable(),
    brand: z.string().nullable(),
    model: z.string().nullable(),
    registrationNumber: z.string().nullable(),
    registrationStatus: z.boolean().nullable(),
    isPriceCertified: z.boolean().nullable(),
    conditionUse: z.string().nullable(),
    dimension: z.string().nullable(),
    location: z.string().nullable(),
    buildingType: z.string().nullable(),
    buildingTypeOther: z.string().nullable(),
    numberOfFloors: z.number().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    isRentedOut: z.boolean().nullable(),
    photos: z.array(PropertyPhotoDto).nullable(),
  })
  .partial()
  .passthrough();
const GetPropertyGroupByIdResponse = z
  .object({
    id: z.string().uuid(),
    groupNumber: z.number().int(),
    groupName: z.string(),
    description: z.string().nullable(),
    pricingAnalysisId: z.string().uuid().nullable(),
    properties: z.array(PropertyGroupItemDto),
  })
  .passthrough();
const DeletePropertyGroupResponse = z.object({ success: z.boolean() }).passthrough();
const UpdatePhotoTopicRequest = z
  .object({ topicName: z.string(), sortOrder: z.number().int(), displayColumns: z.number().int() })
  .passthrough();
const UpdatePhotoTopicResult = z.object({ id: z.string().uuid() }).passthrough();
const UpdateMachineryPropertyRequest = z
  .object({
    propertyName: z.string().nullable().default(null),
    machineName: z.string().nullable().default(null),
    engineNo: z.string().nullable().default(null),
    chassisNo: z.string().nullable().default(null),
    registrationNumber: z.string().nullable().default(null),
    installationStatus: z.string().nullable().default(null),
    machineType: z.string().nullable().default(null),
    registrationStatus: z.boolean().nullable().default(null),
    invoiceNumber: z.string().nullable().default(null),
    isPriceCertified: z.boolean().nullable().default(null),
    brand: z.string().nullable().default(null),
    model: z.string().nullable().default(null),
    series: z.string().nullable().default(null),
    yearOfManufacture: z.number().int().nullable().default(null),
    manufacturer: z.string().nullable().default(null),
    purchaseDate: z.string().datetime({ offset: true }).nullable().default(null),
    purchasePrice: z.number().nullable().default(null),
    capacity: z.string().nullable().default(null),
    quantity: z.number().int().nullable().default(null),
    machineDimensions: z.string().nullable().default(null),
    width: z.number().nullable().default(null),
    length: z.number().nullable().default(null),
    height: z.number().nullable().default(null),
    energyUse: z.string().nullable().default(null),
    energyUseRemark: z.string().nullable().default(null),
    ownerName: z.string().nullable().default(null),
    isOwnerVerified: z.boolean().nullable().default(null),
    isOperational: z.boolean().nullable().default(null),
    location: z.string().nullable().default(null),
    conditionUse: z.string().nullable().default(null),
    machineCondition: z.string().nullable().default(null),
    machineAge: z.number().int().nullable().default(null),
    machineEfficiency: z.string().nullable().default(null),
    machineTechnology: z.string().nullable().default(null),
    usagePurpose: z.string().nullable().default(null),
    machineParts: z.string().nullable().default(null),
    replacementValue: z.number().nullable().default(null),
    conditionValue: z.number().nullable().default(null),
    remark: z.string().nullable().default(null),
    other: z.string().nullable().default(null),
    appraiserOpinion: z.string().nullable().default(null),
  })
  .partial()
  .passthrough();
const GetMachineryPropertyResponse = z
  .object({
    propertyId: z.string().uuid(),
    appraisalId: z.string().uuid(),
    sequenceNumber: z.number().int(),
    propertyType: z.string(),
    description: z.string().nullable(),
    detailId: z.string().uuid(),
    propertyName: z.string().nullable(),
    machineName: z.string().nullable(),
    engineNo: z.string().nullable(),
    chassisNo: z.string().nullable(),
    registrationNumber: z.string().nullable(),
    installationStatus: z.string().nullable(),
    machineType: z.string().nullable(),
    registrationStatus: z.boolean(),
    invoiceNumber: z.string().nullable(),
    isPriceCertified: z.boolean(),
    brand: z.string().nullable(),
    model: z.string().nullable(),
    series: z.string().nullable(),
    yearOfManufacture: z.number().int().nullable(),
    manufacturer: z.string().nullable(),
    purchaseDate: z.string().datetime({ offset: true }).nullable(),
    purchasePrice: z.number().nullable(),
    capacity: z.string().nullable(),
    quantity: z.number().int().nullable(),
    machineDimensions: z.string().nullable(),
    width: z.number().nullable(),
    length: z.number().nullable(),
    height: z.number().nullable(),
    energyUse: z.string().nullable(),
    energyUseRemark: z.string().nullable(),
    ownerName: z.string().nullable(),
    verifiableOwner: z.boolean(),
    isOperational: z.boolean(),
    location: z.string().nullable(),
    conditionUse: z.string().nullable(),
    machineCondition: z.string().nullable(),
    machineAge: z.number().int().nullable(),
    machineEfficiency: z.string().nullable(),
    machineTechnology: z.string().nullable(),
    usagePurpose: z.string().nullable(),
    machineParts: z.string().nullable(),
    replacementValue: z.number().nullable(),
    conditionValue: z.number().nullable(),
    remark: z.string().nullable(),
    other: z.string().nullable(),
    appraiserOpinion: z.string().nullable(),
  })
  .passthrough();
const LandTitleItemData = z
  .object({
    id: z.string().uuid().nullable(),
    titleNumber: z.string(),
    titleType: z.string(),
    bookNumber: z.string().nullish().default(null),
    pageNumber: z.string().nullish().default(null),
    landParcelNumber: z.string().nullish().default(null),
    surveyNumber: z.string().nullish().default(null),
    mapSheetNumber: z.string().nullish().default(null),
    rawang: z.string().nullish().default(null),
    aerialMapName: z.string().nullish().default(null),
    aerialMapNumber: z.string().nullish().default(null),
    rai: z.number().nullish().default(null),
    ngan: z.number().nullish().default(null),
    squareWa: z.number().nullish().default(null),
    boundaryMarkerType: z.string().nullish().default(null),
    boundaryMarkerRemark: z.string().nullish().default(null),
    documentValidationResultType: z.string().nullish().default(null),
    isMissingFromSurvey: z.boolean().nullish().default(null),
    governmentPricePerSqWa: z.number().nullish().default(null),
    governmentPrice: z.number().nullish().default(null),
    remark: z.string().nullish().default(null),
  })
  .passthrough();
const LandAreaDeductionRequest = z
  .object({
    id: z.string().uuid().nullable(),
    reasonCode: z.string(),
    reasonOther: z.string().nullable().default(null),
    areaInSqWa: z.number().nullable().default(null),
    remark: z.string().nullable().default(null),
  })
  .passthrough();
const LeaseAgreementData = z
  .object({
    lesseeName: z.string().nullable().default(null),
    lessorName: z.string().nullable().default(null),
    leasePeriodAsContract: z.number().nullable().default(null),
    remainingLeaseAsAppraisalDate: z.number().nullable().default(null),
    contractNo: z.string().nullable().default(null),
    leaseStartDate: z.string().datetime({ offset: true }).nullable().default(null),
    leaseEndDate: z.string().datetime({ offset: true }).nullable().default(null),
    leaseRentFee: z.number().nullable().default(null),
    rentAdjust: z.number().nullable().default(null),
    sublease: z.string().nullable().default(null),
    additionalExpenses: z.number().nullable().default(null),
    leaseTerminate: z.string().nullable().default(null),
    contractRenewal: z.string().nullable().default(null),
    rentalTermsImpactingPropertyUse: z.string().nullable().default(null),
    terminationOfLease: z.string().nullable().default(null),
    remark: z.string().nullable().default(null),
    isLeaseRegistered: z.boolean().nullable().default(null),
    isLeaseholdPledgeable: z.boolean().nullable().default(null),
  })
  .partial()
  .passthrough();
const UpFrontEntryData = z
  .object({
    atYear: z.string().datetime({ offset: true }),
    upFrontAmount: z.number(),
  })
  .passthrough();
const GrowthPeriodEntryData = z
  .object({
    fromYear: z.number().int(),
    toYear: z.number().int(),
    growthRate: z.number(),
    growthAmount: z.number(),
    totalAmount: z.number(),
  })
  .passthrough();
const RentalScheduleEntryData = z
  .object({
    year: z.number().int(),
    contractStart: z.string().datetime({ offset: true }),
    contractEnd: z.string().datetime({ offset: true }),
    upFront: z.number(),
    contractRentalFee: z.number(),
    totalAmount: z.number(),
    contractRentalFeeGrowthRatePercent: z.number(),
  })
  .passthrough();
const RentalScheduleOverrideData = z
  .object({
    year: z.number().int(),
    upFront: z.number().nullable(),
    contractRentalFee: z.number().nullable(),
  })
  .passthrough();
const RentalInfoData = z
  .object({
    numberOfYears: z.number().int().nullable().default(null),
    firstYearStartDate: z.string().datetime({ offset: true }).nullable().default(null),
    contractRentalFeePerYear: z.number().nullable().default(null),
    upFrontTotalAmount: z.number().nullable().default(null),
    growthRateType: z.string().nullable().default(null),
    growthRatePercent: z.number().nullable().default(null),
    growthIntervalYears: z.number().int().nullable().default(null),
    upFrontEntries: z.array(UpFrontEntryData).nullable().default(null),
    growthPeriodEntries: z.array(GrowthPeriodEntryData).nullable().default(null),
    scheduleEntries: z.array(RentalScheduleEntryData).nullable().default(null),
    scheduleOverrides: z.array(RentalScheduleOverrideData).nullable().default(null),
  })
  .partial()
  .passthrough();
const LandAreaDeductionData = z
  .object({
    id: z.string().uuid().nullable(),
    reasonCode: z.string(),
    reasonOther: z.string().nullable().default(null),
    areaInSqWa: z.number().nullable().default(null),
    remark: z.string().nullable().default(null),
  })
  .passthrough();
const LeaseAgreementDetailDto = z
  .object({
    detailId: z.string().uuid(),
    appraisalPropertyId: z.string().uuid(),
    lesseeName: z.string().nullable(),
    lessorName: z.string().nullable(),
    leasePeriodAsContract: z.number().nullable(),
    remainingLeaseAsAppraisalDate: z.number().nullable(),
    contractNo: z.string().nullable(),
    leaseStartDate: z.string().datetime({ offset: true }).nullable(),
    leaseEndDate: z.string().datetime({ offset: true }).nullable(),
    leaseRentFee: z.number().nullable(),
    rentAdjust: z.number().nullable(),
    sublease: z.string().nullable(),
    additionalExpenses: z.number().nullable(),
    leaseTerminate: z.string().nullable(),
    contractRenewal: z.string().nullable(),
    rentalTermsImpactingPropertyUse: z.string().nullable(),
    terminationOfLease: z.string().nullable(),
    remark: z.string().nullable(),
    isLeaseRegistered: z.boolean().nullable(),
    isLeaseholdPledgeable: z.boolean().nullable(),
  })
  .passthrough();
const UpFrontEntryResponseDto = z
  .object({
    id: z.string().uuid(),
    atYear: z.string().datetime({ offset: true }),
    upFrontAmount: z.number(),
  })
  .passthrough();
const GrowthPeriodEntryResponseDto = z
  .object({
    id: z.string().uuid(),
    fromYear: z.number().int(),
    toYear: z.number().int(),
    growthRate: z.number(),
    growthAmount: z.number(),
    totalAmount: z.number(),
  })
  .passthrough();
const ScheduleEntryResponseDto = z
  .object({
    year: z.number().int(),
    contractStart: z.string().datetime({ offset: true }),
    contractEnd: z.string().datetime({ offset: true }),
    upFront: z.number(),
    contractRentalFee: z.number(),
    totalAmount: z.number(),
    contractRentalFeeGrowthRatePercent: z.number(),
  })
  .passthrough();
const ScheduleOverrideResponseDto = z
  .object({
    year: z.number().int(),
    upFront: z.number().nullable(),
    contractRentalFee: z.number().nullable(),
  })
  .passthrough();
const RentalInfoDto = z
  .object({
    detailId: z.string().uuid(),
    appraisalPropertyId: z.string().uuid(),
    numberOfYears: z.number().int(),
    firstYearStartDate: z.string().datetime({ offset: true }).nullable(),
    contractRentalFeePerYear: z.number(),
    upFrontTotalAmount: z.number(),
    growthRateType: z.string().nullable(),
    growthRatePercent: z.number(),
    growthIntervalYears: z.number().int(),
    upFrontEntries: z.array(UpFrontEntryResponseDto),
    growthPeriodEntries: z.array(GrowthPeriodEntryResponseDto),
    scheduleEntries: z.array(ScheduleEntryResponseDto),
    scheduleOverrides: z.array(ScheduleOverrideResponseDto),
  })
  .passthrough();
const LeaseAgreementDetailDto2 = z
  .object({
    detailId: z.string().uuid(),
    appraisalPropertyId: z.string().uuid(),
    lesseeName: z.string().nullable(),
    lessorName: z.string().nullable(),
    leasePeriodAsContract: z.number().nullable(),
    remainingLeaseAsAppraisalDate: z.number().nullable(),
    contractNo: z.string().nullable(),
    leaseStartDate: z.string().datetime({ offset: true }).nullable(),
    leaseEndDate: z.string().datetime({ offset: true }).nullable(),
    leaseRentFee: z.number().nullable(),
    rentAdjust: z.number().nullable(),
    sublease: z.string().nullable(),
    additionalExpenses: z.number().nullable(),
    leaseTerminate: z.string().nullable(),
    contractRenewal: z.string().nullable(),
    rentalTermsImpactingPropertyUse: z.string().nullable(),
    terminationOfLease: z.string().nullable(),
    remark: z.string().nullable(),
    isLeaseRegistered: z.boolean().nullable(),
    isLeaseholdPledgeable: z.boolean().nullable(),
  })
  .passthrough();
const RentalInfoDto2 = z
  .object({
    detailId: z.string().uuid(),
    appraisalPropertyId: z.string().uuid(),
    numberOfYears: z.number().int(),
    firstYearStartDate: z.string().datetime({ offset: true }).nullable(),
    contractRentalFeePerYear: z.number(),
    upFrontTotalAmount: z.number(),
    growthRateType: z.string().nullable(),
    growthRatePercent: z.number(),
    growthIntervalYears: z.number().int(),
    upFrontEntries: z.array(UpFrontEntryResponseDto),
    growthPeriodEntries: z.array(GrowthPeriodEntryResponseDto),
    scheduleEntries: z.array(ScheduleEntryResponseDto),
    scheduleOverrides: z.array(ScheduleOverrideResponseDto),
  })
  .passthrough();
const UpdateLandPropertyRequest = z
  .object({
    propertyName: z.string().nullable().default(null),
    landDescription: z.string().nullable().default(null),
    latitude: z.number().nullable().default(null),
    longitude: z.number().nullable().default(null),
    subDistrict: z.string().nullable().default(null),
    district: z.string().nullable().default(null),
    province: z.string().nullable().default(null),
    landOffice: z.string().nullable().default(null),
    dopaSubDistrict: z.string().nullable().default(null),
    dopaDistrict: z.string().nullable().default(null),
    dopaProvince: z.string().nullable().default(null),
    ownerNameLand: z.string().nullable().default(null),
    isOwnerVerifiedLand: z.boolean().nullable().default(null),
    obligationType: z.array(z.string()).nullable().default(null),
    obligationDetails: z.string().nullable().default(null),
    mortgageDetails: z.string().nullable().default(null),
    isLandLocationVerified: z.boolean().nullable().default(null),
    landCheckMethodType: z.array(z.string()).nullable().default(null),
    landCheckMethodTypeOther: z.string().nullable().default(null),
    landLocationRemark: z.string().nullable().default(null),
    street: z.string().nullable().default(null),
    soi: z.string().nullable().default(null),
    distanceFromMainRoad: z.number().nullable().default(null),
    village: z.string().nullable().default(null),
    addressLocation: z.string().nullable().default(null),
    landShapeType: z.string().nullable().default(null),
    landShapeTypeOther: z.string().nullable().default(null),
    developmentSuitabilityType: z.string().nullable().default(null),
    urbanPlanningType: z.string().nullable().default(null),
    urbanPlanningColor: z.string().nullable().default(null),
    urbanPlanningColorOther: z.string().nullable().default(null),
    landZoneType: z.array(z.string()).nullable().default(null),
    landZoneTypeOther: z.string().nullable().default(null),
    plotLocationType: z.array(z.string()).nullable().default(null),
    plotLocationTypeOther: z.string().nullable().default(null),
    landFillType: z.string().nullable().default(null),
    landFillTypeOther: z.string().nullable().default(null),
    landFillPercent: z.number().nullable().default(null),
    soilLevel: z.number().nullable().default(null),
    carriagewayWidth: z.number().nullable().default(null),
    rightOfWayWidth: z.number().nullable().default(null),
    numberOfLanes: z.number().int().nullable().default(null),
    roadFrontage: z.number().nullable().default(null),
    numberOfSidesFacingRoad: z.number().int().nullable().default(null),
    roadPassInFrontOfLand: z.string().nullable().default(null),
    landAccessibilityType: z.string().nullable().default(null),
    landAccessibilityRemark: z.string().nullable().default(null),
    roadSurfaceType: z.string().nullable().default(null),
    roadSurfaceTypeOther: z.string().nullable().default(null),
    hasElectricity: z.boolean().nullable().default(null),
    electricityDistance: z.number().nullable().default(null),
    publicUtilityType: z.array(z.string()).nullable().default(null),
    publicUtilityTypeOther: z.string().nullable().default(null),
    landUseType: z.array(z.string()).nullable().default(null),
    landUseTypeOther: z.string().nullable().default(null),
    landEntranceExitType: z.array(z.string()).nullable().default(null),
    landEntranceExitTypeOther: z.string().nullable().default(null),
    transportationAccessType: z.array(z.string()).nullable().default(null),
    transportationAccessTypeOther: z.string().nullable().default(null),
    environmentType: z.array(z.string()).nullable().default(null),
    environmentTypeOther: z.string().nullable().default(null),
    propertyAnticipationType: z.string().nullable().default(null),
    propertyAnticipationTypeOther: z.string().nullable().default(null),
    isExpropriated: z.boolean().nullable().default(null),
    expropriationRemark: z.string().nullable().default(null),
    isInExpropriationLine: z.boolean().nullable().default(null),
    expropriationLineRemark: z.string().nullable().default(null),
    royalDecree: z.string().nullable().default(null),
    isEncroached: z.boolean().nullable().default(null),
    encroachmentRemark: z.string().nullable().default(null),
    isLandlocked: z.boolean().nullable().default(null),
    landlockedRemark: z.string().nullable().default(null),
    isForestBoundary: z.boolean().nullable().default(null),
    forestBoundaryRemark: z.string().nullable().default(null),
    hasFloodProblem: z.boolean().nullable().default(null),
    floodProblemRemark: z.string().nullable().default(null),
    hasPollutionProblem: z.boolean().nullable().default(null),
    pollutionType: z.array(z.string()).nullable().default(null),
    pollutionTypeOther: z.string().nullable().default(null),
    pollutionProblemRemark: z.string().nullable().default(null),
    hasOtherEnvironmentProblem: z.boolean().nullable().default(null),
    otherEnvironmentProblemRemark: z.string().nullable().default(null),
    otherLegalLimitations: z.string().nullable().default(null),
    evictionType: z.array(z.string()).nullable().default(null),
    evictionTypeOther: z.string().nullable().default(null),
    evictionRemark: z.string().nullable().default(null),
    allocationType: z.string().nullable().default(null),
    northAdjacentArea: z.string().nullable().default(null),
    northBoundaryLength: z.number().nullable().default(null),
    southAdjacentArea: z.string().nullable().default(null),
    southBoundaryLength: z.number().nullable().default(null),
    eastAdjacentArea: z.string().nullable().default(null),
    eastBoundaryLength: z.number().nullable().default(null),
    westAdjacentArea: z.string().nullable().default(null),
    westBoundaryLength: z.number().nullable().default(null),
    pondArea: z.number().nullable().default(null),
    pondDepth: z.number().nullable().default(null),
    hasBuilding: z.boolean().nullable().default(null),
    hasBuildingOther: z.string().nullable().default(null),
    remark: z.string().nullable().default(null),
    titles: z.array(LandTitleItemData).nullable().default(null),
    landAreaDeductions: z.array(LandAreaDeductionData).nullable().default(null),
    isRentedOut: z.boolean().nullable().default(null),
    leaseAgreement: LeaseAgreementData,
    rentalInfo: RentalInfoData,
  })
  .partial()
  .passthrough();
const GetLandPropertyResponse = z
  .object({
    propertyId: z.string().uuid(),
    appraisalId: z.string().uuid(),
    sequenceNumber: z.number().int(),
    propertyType: z.string(),
    description: z.string().nullable(),
    landDetailId: z.string().uuid().nullable(),
    propertyName: z.string().nullable(),
    landOffice: z.string().nullable(),
    landDescription: z.string().nullable(),
    ownerName: z.string().nullable(),
    isOwnerVerified: z.boolean(),
    obligationType: z.array(z.string()).nullable(),
    obligationDetails: z.string().nullable(),
    mortgageDetails: z.string().nullable(),
    street: z.string().nullable(),
    soi: z.string().nullable(),
    village: z.string().nullable(),
    subDistrict: z.string().nullable(),
    district: z.string().nullable(),
    province: z.string().nullable(),
    dopaSubDistrict: z.string().nullable(),
    dopaDistrict: z.string().nullable(),
    dopaProvince: z.string().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    isLandLocationVerified: z.boolean().nullable(),
    landCheckMethodType: z.array(z.string()).nullable(),
    landCheckMethodTypeOther: z.string().nullable(),
    landLocationRemark: z.string().nullable(),
    distanceFromMainRoad: z.number().nullable(),
    addressLocation: z.string().nullable(),
    landShapeType: z.string().nullable(),
    landShapeTypeOther: z.string().nullable(),
    developmentSuitabilityType: z.string().nullable(),
    urbanPlanningType: z.string().nullable(),
    urbanPlanningColor: z.string().nullable(),
    urbanPlanningColorOther: z.string().nullable(),
    landZoneType: z.array(z.string()).nullable(),
    landZoneTypeOther: z.string().nullable(),
    plotLocationType: z.array(z.string()).nullable(),
    plotLocationTypeOther: z.string().nullable(),
    landFillType: z.string().nullable(),
    landFillTypeOther: z.string().nullable(),
    landFillPercent: z.number().nullable(),
    soilLevel: z.number().nullable(),
    carriagewayWidth: z.number().nullable(),
    rightOfWayWidth: z.number().nullable(),
    numberOfLanes: z.number().int().nullable(),
    roadFrontage: z.number().nullable(),
    numberOfSidesFacingRoad: z.number().int().nullable(),
    roadPassInFrontOfLand: z.string().nullable(),
    landAccessibilityType: z.string().nullable(),
    landAccessibilityRemark: z.string().nullable(),
    roadSurfaceType: z.string().nullable(),
    roadSurfaceTypeOther: z.string().nullable(),
    hasElectricity: z.boolean().nullable(),
    electricityDistance: z.number().nullable(),
    publicUtilityType: z.array(z.string()).nullable(),
    publicUtilityTypeOther: z.string().nullable(),
    landUseType: z.array(z.string()).nullable(),
    landUseTypeOther: z.string().nullable(),
    landEntranceExitType: z.array(z.string()).nullable(),
    landEntranceExitTypeOther: z.string().nullable(),
    transportationAccessType: z.array(z.string()).nullable(),
    transportationAccessTypeOther: z.string().nullable(),
    environmentType: z.array(z.string()).nullable(),
    environmentTypeOther: z.string().nullable(),
    propertyAnticipationType: z.string().nullable(),
    propertyAnticipationTypeOther: z.string().nullable(),
    isExpropriated: z.boolean().nullable(),
    expropriationRemark: z.string().nullable(),
    isInExpropriationLine: z.boolean().nullable(),
    expropriationLineRemark: z.string().nullable(),
    royalDecree: z.string().nullable(),
    isEncroached: z.boolean().nullable(),
    encroachmentRemark: z.string().nullable(),
    isLandlocked: z.boolean().nullable(),
    landlockedRemark: z.string().nullable(),
    isForestBoundary: z.boolean().nullable(),
    forestBoundaryRemark: z.string().nullable(),
    hasFloodProblem: z.boolean().nullable(),
    floodProblemRemark: z.string().nullable(),
    hasPollutionProblem: z.boolean().nullable(),
    pollutionType: z.array(z.string()).nullable(),
    pollutionTypeOther: z.string().nullable(),
    pollutionProblemRemark: z.string().nullable(),
    hasOtherEnvironmentProblem: z.boolean().nullable(),
    otherEnvironmentProblemRemark: z.string().nullable(),
    otherLegalLimitations: z.string().nullable(),
    evictionType: z.array(z.string()).nullable(),
    evictionTypeOther: z.string().nullable(),
    evictionRemark: z.string().nullable(),
    allocationType: z.string().nullable(),
    northAdjacentArea: z.string().nullable(),
    northBoundaryLength: z.number().nullable(),
    southAdjacentArea: z.string().nullable(),
    southBoundaryLength: z.number().nullable(),
    eastAdjacentArea: z.string().nullable(),
    eastBoundaryLength: z.number().nullable(),
    westAdjacentArea: z.string().nullable(),
    westBoundaryLength: z.number().nullable(),
    pondArea: z.number().nullable(),
    pondDepth: z.number().nullable(),
    hasBuilding: z.boolean().nullable(),
    hasBuildingOther: z.string().nullable(),
    remark: z.string().nullable(),
    totalLandAreaInSqWa: z.number(),
    netLandAreaInSqWa: z.number(),
    titles: z.array(LandTitleItemData).nullable(),
    landAreaDeductions: z.array(LandAreaDeductionData).nullable(),
    isRentedOut: z.boolean().nullable(),
    leaseAgreement: LeaseAgreementDetailDto,
    rentalInfo: RentalInfoDto,
  })
  .partial()
  .passthrough();
const DepreciationPeriodItemData = z
  .object({
    atYear: z.number().int(),
    toYear: z.number().int(),
    depreciationPerYear: z.number(),
    totalDepreciationPct: z.number(),
    priceDepreciation: z.number(),
  })
  .passthrough();
const DepreciationItemData = z
  .object({
    id: z.string().uuid().nullable(),
    depreciationMethod: z.string(),
    areaDescription: z.string().nullish().default(null),
    area: z.number().optional().default(0),
    year: z.number().int().optional().default(0),
    isBuilding: z.boolean().optional().default(true),
    pricePerSqMBeforeDepreciation: z.number().optional().default(0),
    priceBeforeDepreciation: z.number().optional().default(0),
    pricePerSqMAfterDepreciation: z.number().optional().default(0),
    priceAfterDepreciation: z.number().optional().default(0),
    depreciationYearPct: z.number().optional().default(0),
    totalDepreciationPct: z.number().optional().default(0),
    priceDepreciation: z.number().optional().default(0),
    depreciationPeriods: z.array(DepreciationPeriodItemData).nullish().default(null),
  })
  .passthrough();
const SurfaceItemData = z
  .object({
    id: z.string().uuid().nullable(),
    fromFloorNumber: z.number().int(),
    toFloorNumber: z.number().int(),
    floorType: z.string().nullish().default(null),
    floorStructureType: z.string().nullish().default(null),
    floorStructureTypeOther: z.string().nullish().default(null),
    floorSurfaceType: z.string().nullish().default(null),
    floorSurfaceTypeOther: z.string().nullish().default(null),
  })
  .passthrough();
const ConstructionWorkDetailData = z
  .object({
    id: z.string().uuid().nullable(),
    constructionWorkGroupId: z.string().uuid(),
    constructionWorkItemId: z.string().uuid().nullable(),
    workItemName: z.string(),
    displayOrder: z.number().int(),
    proportionPct: z.number(),
    previousProgressPct: z.number(),
    currentProgressPct: z.number(),
  })
  .passthrough();
const ConstructionInspectionData = z
  .object({
    isFullDetail: z.boolean(),
    totalValue: z.number(),
    summaryDetail: z.string().nullish().default(null),
    summaryPreviousProgressPct: z.number().nullish().default(null),
    summaryPreviousValue: z.number().nullish().default(null),
    summaryCurrentProgressPct: z.number().nullish().default(null),
    summaryCurrentValue: z.number().nullish().default(null),
    currentValueOverride: z.number().nullish().default(null),
    remark: z.string().nullish().default(null),
    documentId: z.string().uuid().nullish().default(null),
    documentFileName: z.string().nullish().default(null),
    documentFilePath: z.string().nullish().default(null),
    workDetails: z.array(ConstructionWorkDetailData).nullish().default(null),
  })
  .passthrough();
const UpdateLandAndBuildingPropertyRequest = z
  .object({
    propertyName: z.string().nullable().default(null),
    landDescription: z.string().nullable().default(null),
    latitude: z.number().nullable().default(null),
    longitude: z.number().nullable().default(null),
    subDistrict: z.string().nullable().default(null),
    district: z.string().nullable().default(null),
    province: z.string().nullable().default(null),
    landOffice: z.string().nullable().default(null),
    dopaSubDistrict: z.string().nullable().default(null),
    dopaDistrict: z.string().nullable().default(null),
    dopaProvince: z.string().nullable().default(null),
    ownerNameLand: z.string().nullable().default(null),
    isOwnerVerifiedLand: z.boolean().nullable().default(null),
    obligationType: z.array(z.string()).nullable().default(null),
    obligationDetails: z.string().nullable().default(null),
    mortgageDetails: z.string().nullable().default(null),
    isLandLocationVerified: z.boolean().nullable().default(null),
    landCheckMethodType: z.array(z.string()).nullable().default(null),
    landCheckMethodTypeOther: z.string().nullable().default(null),
    landLocationRemark: z.string().nullable().default(null),
    street: z.string().nullable().default(null),
    soi: z.string().nullable().default(null),
    distanceFromMainRoad: z.number().nullable().default(null),
    village: z.string().nullable().default(null),
    addressLocation: z.string().nullable().default(null),
    landShapeType: z.string().nullable().default(null),
    landShapeTypeOther: z.string().nullable().default(null),
    developmentSuitabilityType: z.string().nullable().default(null),
    urbanPlanningType: z.string().nullable().default(null),
    urbanPlanningColor: z.string().nullable().default(null),
    urbanPlanningColorOther: z.string().nullable().default(null),
    landZoneType: z.array(z.string()).nullable().default(null),
    landZoneTypeOther: z.string().nullable().default(null),
    plotLocationType: z.array(z.string()).nullable().default(null),
    plotLocationTypeOther: z.string().nullable().default(null),
    landFillType: z.string().nullable().default(null),
    landFillTypeOther: z.string().nullable().default(null),
    landFillPercent: z.number().nullable().default(null),
    soilLevel: z.number().nullable().default(null),
    carriagewayWidth: z.number().nullable().default(null),
    rightOfWayWidth: z.number().nullable().default(null),
    numberOfLanes: z.number().int().nullable().default(null),
    roadFrontage: z.number().nullable().default(null),
    numberOfSidesFacingRoad: z.number().int().nullable().default(null),
    roadPassInFrontOfLand: z.string().nullable().default(null),
    landAccessibilityType: z.string().nullable().default(null),
    landAccessibilityRemark: z.string().nullable().default(null),
    roadSurfaceType: z.string().nullable().default(null),
    roadSurfaceTypeOther: z.string().nullable().default(null),
    hasElectricity: z.boolean().nullable().default(null),
    electricityDistance: z.number().nullable().default(null),
    publicUtilityType: z.array(z.string()).nullable().default(null),
    publicUtilityTypeOther: z.string().nullable().default(null),
    landUseType: z.array(z.string()).nullable().default(null),
    landUseTypeOther: z.string().nullable().default(null),
    landEntranceExitType: z.array(z.string()).nullable().default(null),
    landEntranceExitTypeOther: z.string().nullable().default(null),
    transportationAccessType: z.array(z.string()).nullable().default(null),
    transportationAccessTypeOther: z.string().nullable().default(null),
    environmentType: z.array(z.string()).nullable().default(null),
    environmentTypeOther: z.string().nullable().default(null),
    propertyAnticipationType: z.string().nullable().default(null),
    propertyAnticipationTypeOther: z.string().nullable().default(null),
    isExpropriated: z.boolean().nullable().default(null),
    expropriationRemark: z.string().nullable().default(null),
    isInExpropriationLine: z.boolean().nullable().default(null),
    expropriationLineRemark: z.string().nullable().default(null),
    royalDecree: z.string().nullable().default(null),
    isEncroached: z.boolean().nullable().default(null),
    encroachmentRemark: z.string().nullable().default(null),
    isLandlocked: z.boolean().nullable().default(null),
    landlockedRemark: z.string().nullable().default(null),
    isForestBoundary: z.boolean().nullable().default(null),
    forestBoundaryRemark: z.string().nullable().default(null),
    hasFloodProblem: z.boolean().nullable().default(null),
    floodProblemRemark: z.string().nullable().default(null),
    hasPollutionProblem: z.boolean().nullable().default(null),
    pollutionType: z.array(z.string()).nullable().default(null),
    pollutionTypeOther: z.string().nullable().default(null),
    pollutionProblemRemark: z.string().nullable().default(null),
    hasOtherEnvironmentProblem: z.boolean().nullable().default(null),
    otherEnvironmentProblemRemark: z.string().nullable().default(null),
    otherLegalLimitations: z.string().nullable().default(null),
    evictionType: z.array(z.string()).nullable().default(null),
    evictionTypeOther: z.string().nullable().default(null),
    evictionRemark: z.string().nullable().default(null),
    allocationType: z.string().nullable().default(null),
    northAdjacentArea: z.string().nullable().default(null),
    northBoundaryLength: z.number().nullable().default(null),
    southAdjacentArea: z.string().nullable().default(null),
    southBoundaryLength: z.number().nullable().default(null),
    eastAdjacentArea: z.string().nullable().default(null),
    eastBoundaryLength: z.number().nullable().default(null),
    westAdjacentArea: z.string().nullable().default(null),
    westBoundaryLength: z.number().nullable().default(null),
    pondArea: z.number().nullable().default(null),
    pondDepth: z.number().nullable().default(null),
    hasBuilding: z.boolean().nullable().default(null),
    hasBuildingOther: z.string().nullable().default(null),
    titles: z.array(LandTitleItemData).nullable().default(null),
    landAreaDeductions: z.array(LandAreaDeductionData).nullable().default(null),
    buildingNumber: z.string().nullable().default(null),
    modelName: z.string().nullable().default(null),
    builtOnTitleNumber: z.string().nullable().default(null),
    houseNumber: z.string().nullable().default(null),
    houseNumberStatus: z.string().nullable().default(null),
    ownerNameBuilding: z.string().nullable().default(null),
    isOwnerVerifiedBuilding: z.boolean().nullable().default(null),
    buildingConditionType: z.string().nullable().default(null),
    buildingConditionTypeOther: z.string().nullable().default(null),
    isUnderConstruction: z.boolean().nullable().default(null),
    constructionLicenseExpirationDate: z
      .string()
      .datetime({ offset: true })
      .nullable()
      .default(null),
    constructionLicenseNumber: z.string().nullable().default(null),
    isAppraisable: z.boolean().nullable().default(null),
    notAppraisableReason: z.string().nullable().default(null),
    buildingType: z.string().nullable().default(null),
    buildingTypeOther: z.string().nullable().default(null),
    numberOfFloors: z.number().nullable().default(null),
    decorationType: z.string().nullable().default(null),
    decorationTypeOther: z.string().nullable().default(null),
    isEncroachingOthers: z.boolean().nullable().default(null),
    encroachingOthersRemark: z.string().nullable().default(null),
    encroachingOthersArea: z.number().nullable().default(null),
    buildingMaterialType: z.string().nullable().default(null),
    buildingStyleType: z.string().nullable().default(null),
    buildingStyleTypeOther: z.string().nullable().default(null),
    isResidential: z.boolean().nullable().default(null),
    buildingAge: z.number().int().nullable().default(null),
    constructionYear: z.number().int().nullable().default(null),
    residentialRemark: z.string().nullable().default(null),
    constructionStyleType: z.string().nullable().default(null),
    constructionStyleRemark: z.string().nullable().default(null),
    structureType: z.array(z.string()).nullable().default(null),
    structureTypeOther: z.string().nullable().default(null),
    roofFrameType: z.array(z.string()).nullable().default(null),
    roofFrameTypeOther: z.string().nullable().default(null),
    roofType: z.array(z.string()).nullable().default(null),
    roofTypeOther: z.string().nullable().default(null),
    ceilingType: z.array(z.string()).nullable().default(null),
    ceilingTypeOther: z.string().nullable().default(null),
    interiorWallType: z.array(z.string()).nullable().default(null),
    interiorWallTypeOther: z.string().nullable().default(null),
    exteriorWallType: z.array(z.string()).nullable().default(null),
    exteriorWallTypeOther: z.string().nullable().default(null),
    fenceType: z.array(z.string()).nullable().default(null),
    fenceTypeOther: z.string().nullable().default(null),
    constructionType: z.string().nullable().default(null),
    constructionTypeOther: z.string().nullable().default(null),
    buildingWidth: z.number().nullable().default(null),
    buildingLength: z.number().nullable().default(null),
    spaceDivision: z.string().nullable().default(null),
    maintenanceType: z.string().nullable().default(null),
    maintenanceTypeOther: z.string().nullable().default(null),
    doorType: z.array(z.string()).nullable().default(null),
    doorTypeOther: z.string().nullable().default(null),
    windowType: z.array(z.string()).nullable().default(null),
    windowTypeOther: z.string().nullable().default(null),
    sanitaryType: z.array(z.string()).nullable().default(null),
    sanitaryTypeOther: z.string().nullable().default(null),
    buildingSystemType: z.array(z.string()).nullable().default(null),
    buildingSystemTypeOther: z.string().nullable().default(null),
    utilizationType: z.string().nullable().default(null),
    utilizationTypeOther: z.string().nullable().default(null),
    otherPurposeUsage: z.string().nullable().default(null),
    totalBuildingArea: z.number().nullable().default(null),
    buildingCostValue: z.number().nullable().default(null),
    buildingInsurancePrice: z.number().nullable().default(null),
    remark: z.string().nullable().default(null),
    depreciationDetails: z.array(DepreciationItemData).nullable().default(null),
    surfaces: z.array(SurfaceItemData).nullable().default(null),
    constructionInspection: ConstructionInspectionData.nullable().default(null),
    isRentedOut: z.boolean().nullable().default(null),
    leaseAgreement: LeaseAgreementData,
    rentalInfo: RentalInfoData,
  })
  .partial()
  .passthrough();
const BuildingAppraisalDepreciationPeriodDto = z
  .object({
    id: z.string().uuid(),
    atYear: z.number().int(),
    toYear: z.number().int(),
    depreciationPerYear: z.number(),
    totalDepreciationPct: z.number(),
    priceDepreciation: z.number(),
  })
  .passthrough();
const BuildingAppraisalDepreciationDetailDto = z
  .object({
    id: z.string().uuid(),
    areaDescription: z.string().nullable(),
    area: z.number(),
    pricePerSqMBeforeDepreciation: z.number(),
    priceBeforeDepreciation: z.number(),
    year: z.number().int(),
    isBuilding: z.boolean(),
    depreciationMethod: z.string(),
    depreciationYearPct: z.number(),
    totalDepreciationPct: z.number(),
    priceDepreciation: z.number(),
    pricePerSqMAfterDepreciation: z.number(),
    priceAfterDepreciation: z.number(),
    depreciationPeriods: z.array(BuildingAppraisalDepreciationPeriodDto),
  })
  .passthrough();
const BuildingAppraisalSurfaceDto = z
  .object({
    id: z.string().uuid(),
    fromFloorNumber: z.number().int(),
    toFloorNumber: z.number().int(),
    floorType: z.string().nullable(),
    floorStructureType: z.string().nullable(),
    floorStructureTypeOther: z.string().nullable(),
    floorSurfaceType: z.string().nullable(),
    floorSurfaceTypeOther: z.string().nullable(),
  })
  .passthrough();
const ConstructionWorkDetailDto = z
  .object({
    id: z.string().uuid(),
    constructionWorkGroupId: z.string().uuid(),
    constructionWorkItemId: z.string().uuid().nullable(),
    workItemName: z.string(),
    displayOrder: z.number().int(),
    constructionValue: z.number(),
    previousProgressPct: z.number(),
    currentProgressPct: z.number(),
    proportionPct: z.number(),
    currentProportionPct: z.number(),
    previousPropertyValue: z.number(),
    currentPropertyValue: z.number(),
  })
  .passthrough();
const ConstructionInspectionDto = z
  .object({
    id: z.string().uuid(),
    appraisalPropertyId: z.string().uuid(),
    isFullDetail: z.boolean(),
    totalValue: z.number(),
    summaryDetail: z.string().nullable(),
    summaryPreviousProgressPct: z.number().nullable(),
    summaryPreviousValue: z.number().nullable(),
    summaryCurrentProgressPct: z.number().nullable(),
    summaryCurrentValue: z.number().nullable(),
    isCurrentValueOverridden: z.boolean(),
    remark: z.string().nullable(),
    documentId: z.string().uuid().nullable(),
    documentFileName: z.string().nullable(),
    documentFilePath: z.string().nullable(),
    workDetails: z.array(ConstructionWorkDetailDto).nullable(),
  })
  .passthrough();
const GetLandAndBuildingPropertyResponse = z
  .object({
    propertyId: z.string().uuid(),
    appraisalId: z.string().uuid(),
    sequenceNumber: z.number().int(),
    propertyType: z.string(),
    description: z.string().nullable(),
    detailId: z.string().uuid(),
    propertyName: z.string().nullable(),
    landDescription: z.string().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    subDistrict: z.string().nullable(),
    district: z.string().nullable(),
    province: z.string().nullable(),
    landOffice: z.string().nullable(),
    dopaSubDistrict: z.string().nullable(),
    dopaDistrict: z.string().nullable(),
    dopaProvince: z.string().nullable(),
    ownerNameLand: z.string().nullable().optional(),
    isOwnerVerifiedLand: z.boolean().nullable().optional(),
    obligationType: z.array(z.string()).nullable(),
    obligationDetails: z.string().nullable(),
    mortgageDetails: z.string().nullable(),
    isLandLocationVerified: z.boolean().nullable(),
    landCheckMethodType: z.array(z.string()).nullable(),
    landCheckMethodTypeOther: z.string().nullable(),
    landLocationRemark: z.string().nullable(),
    street: z.string().nullable(),
    soi: z.string().nullable(),
    distanceFromMainRoad: z.number().nullable(),
    village: z.string().nullable(),
    addressLocation: z.string().nullable(),
    landShapeType: z.string().nullable(),
    landShapeTypeOther: z.string().nullable(),
    developmentSuitabilityType: z.string().nullable(),
    urbanPlanningType: z.string().nullable(),
    urbanPlanningColor: z.string().nullable(),
    urbanPlanningColorOther: z.string().nullable(),
    landZoneType: z.array(z.string()).nullable(),
    landZoneTypeOther: z.string().nullable(),
    plotLocationType: z.array(z.string()).nullable(),
    plotLocationTypeOther: z.string().nullable(),
    landFillType: z.string().nullable(),
    landFillTypeOther: z.string().nullable(),
    landFillPercent: z.number().nullable(),
    soilLevel: z.number().nullable(),
    carriagewayWidth: z.number().nullable(),
    rightOfWayWidth: z.number().nullable(),
    numberOfLanes: z.number().int().nullable(),
    roadFrontage: z.number().nullable(),
    numberOfSidesFacingRoad: z.number().int().nullable(),
    roadPassInFrontOfLand: z.string().nullable(),
    landAccessibilityType: z.string().nullable(),
    landAccessibilityRemark: z.string().nullable(),
    roadSurfaceType: z.string().nullable(),
    roadSurfaceTypeOther: z.string().nullable(),
    hasElectricity: z.boolean().nullable(),
    electricityDistance: z.number().nullable(),
    publicUtilityType: z.array(z.string()).nullable(),
    publicUtilityTypeOther: z.string().nullable(),
    landUseType: z.array(z.string()).nullable(),
    landUseTypeOther: z.string().nullable(),
    landEntranceExitType: z.array(z.string()).nullable(),
    landEntranceExitTypeOther: z.string().nullable(),
    transportationAccessType: z.array(z.string()).nullable(),
    transportationAccessTypeOther: z.string().nullable(),
    environmentType: z.array(z.string()).nullable(),
    environmentTypeOther: z.string().nullable(),
    propertyAnticipationType: z.string().nullable(),
    propertyAnticipationTypeOther: z.string().nullable(),
    isExpropriated: z.boolean().nullable(),
    expropriationRemark: z.string().nullable(),
    isInExpropriationLine: z.boolean().nullable(),
    expropriationLineRemark: z.string().nullable(),
    royalDecree: z.string().nullable(),
    isEncroached: z.boolean().nullable(),
    encroachmentRemark: z.string().nullable(),
    isLandlocked: z.boolean().nullable(),
    landlockedRemark: z.string().nullable(),
    isForestBoundary: z.boolean().nullable(),
    forestBoundaryRemark: z.string().nullable(),
    hasFloodProblem: z.boolean().nullable(),
    floodProblemRemark: z.string().nullable(),
    hasPollutionProblem: z.boolean().nullable(),
    pollutionType: z.array(z.string()).nullable(),
    pollutionTypeOther: z.string().nullable(),
    pollutionProblemRemark: z.string().nullable(),
    hasOtherEnvironmentProblem: z.boolean().nullable(),
    otherEnvironmentProblemRemark: z.string().nullable(),
    otherLegalLimitations: z.string().nullable(),
    evictionType: z.array(z.string()).nullable(),
    evictionTypeOther: z.string().nullable(),
    evictionRemark: z.string().nullable(),
    allocationType: z.string().nullable(),
    northAdjacentArea: z.string().nullable(),
    northBoundaryLength: z.number().nullable(),
    southAdjacentArea: z.string().nullable(),
    southBoundaryLength: z.number().nullable(),
    eastAdjacentArea: z.string().nullable(),
    eastBoundaryLength: z.number().nullable(),
    westAdjacentArea: z.string().nullable(),
    westBoundaryLength: z.number().nullable(),
    pondArea: z.number().nullable(),
    pondDepth: z.number().nullable(),
    hasBuilding: z.boolean().nullable(),
    hasBuildingOther: z.string().nullable(),
    totalLandAreaInSqWa: z.number(),
    netLandAreaInSqWa: z.number(),
    titles: z.array(LandTitleItemData).nullable(),
    landAreaDeductions: z.array(LandAreaDeductionData).nullable(),
    buildingNumber: z.string().nullable(),
    modelName: z.string().nullable(),
    builtOnTitleNumber: z.string().nullable(),
    houseNumber: z.string().nullable(),
    houseNumberStatus: z.string().nullable(),
    ownerNameBuilding: z.string().nullable().optional(),
    isOwnerVerifiedBuilding: z.boolean().nullable().optional(),
    buildingConditionType: z.string().nullable(),
    buildingConditionTypeOther: z.string().nullable(),
    isUnderConstruction: z.boolean().nullable(),
    constructionLicenseExpirationDate: z.string().datetime({ offset: true }).nullable(),
    constructionLicenseNumber: z.string().nullable(),
    isAppraisable: z.boolean().nullable(),
    notAppraisableReason: z.string().nullable(),
    buildingType: z.string().nullable(),
    buildingTypeOther: z.string().nullable(),
    numberOfFloors: z.number().nullable(),
    decorationType: z.string().nullable(),
    decorationTypeOther: z.string().nullable(),
    isEncroachingOthers: z.boolean().nullable(),
    encroachingOthersRemark: z.string().nullable(),
    encroachingOthersArea: z.number().nullable(),
    buildingMaterialType: z.string().nullable(),
    buildingStyleType: z.string().nullable(),
    buildingStyleTypeOther: z.string().nullable(),
    isResidential: z.boolean().nullable(),
    buildingAge: z.number().int().nullable(),
    constructionYear: z.number().int().nullable(),
    residentialRemark: z.string().nullable(),
    constructionStyleType: z.string().nullable(),
    constructionStyleRemark: z.string().nullable(),
    structureType: z.array(z.string()).nullable(),
    structureTypeOther: z.string().nullable(),
    roofFrameType: z.array(z.string()).nullable(),
    roofFrameTypeOther: z.string().nullable(),
    roofType: z.array(z.string()).nullable(),
    roofTypeOther: z.string().nullable(),
    ceilingType: z.array(z.string()).nullable(),
    ceilingTypeOther: z.string().nullable(),
    interiorWallType: z.array(z.string()).nullable(),
    interiorWallTypeOther: z.string().nullable(),
    exteriorWallType: z.array(z.string()).nullable(),
    exteriorWallTypeOther: z.string().nullable(),
    fenceType: z.array(z.string()).nullable(),
    fenceTypeOther: z.string().nullable(),
    constructionType: z.string().nullable(),
    constructionTypeOther: z.string().nullable(),
    buildingWidth: z.number().nullable(),
    buildingLength: z.number().nullable(),
    spaceDivision: z.string().nullable(),
    maintenanceType: z.string().nullable(),
    maintenanceTypeOther: z.string().nullable(),
    doorType: z.array(z.string()).nullable(),
    doorTypeOther: z.string().nullable(),
    windowType: z.array(z.string()).nullable(),
    windowTypeOther: z.string().nullable(),
    sanitaryType: z.array(z.string()).nullable(),
    sanitaryTypeOther: z.string().nullable(),
    buildingSystemType: z.array(z.string()).nullable(),
    buildingSystemTypeOther: z.string().nullable(),
    utilizationType: z.string().nullable(),
    utilizationTypeOther: z.string().nullable(),
    totalBuildingArea: z.number().nullable(),
    buildingCostValue: z.number().nullable(),
    buildingInsurancePrice: z.number().nullable(),
    remark: z.string().nullable().optional(),
    depreciationDetails: z.array(BuildingAppraisalDepreciationDetailDto),
    surfaces: z.array(BuildingAppraisalSurfaceDto),
    constructionInspection: ConstructionInspectionDto.nullable(),
    isRentedOut: z.boolean().nullable().default(null),
    leaseAgreement: LeaseAgreementDetailDto2,
    rentalInfo: RentalInfoDto2,
  })
  .passthrough();
const UpdateGalleryPhotoRequest = z
  .object({
    photoCategory: z.string().nullable(),
    caption: z.string().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    capturedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const UpdateGalleryPhotoResponse = z.object({ id: z.string().uuid() }).passthrough();
const CondoAppraisalAreaDetailDto = z
  .object({
    id: z.string().uuid().nullable(),
    areaDescription: z.string().nullable(),
    areaSize: z.number().nullable(),
  })
  .passthrough();
const UpdateCondoPropertyRequest = z
  .object({
    propertyName: z.string().nullable().default(null),
    condoName: z.string().nullable().default(null),
    buildingNumber: z.string().nullable().default(null),
    modelName: z.string().nullable().default(null),
    condoRegistrationNumber: z.string().nullable().default(null),
    roomNumber: z.string().nullable().default(null),
    floorNumber: z.string().nullable().default(null),
    usableArea: z.number().nullable().default(null),
    isUnderConstruction: z.boolean().nullable().default(null),
    titleNumber: z.string().nullable().default(null),
    titleType: z.string().nullable().default(null),
    latitude: z.number().nullable().default(null),
    longitude: z.number().nullable().default(null),
    subDistrict: z.string().nullable().default(null),
    district: z.string().nullable().default(null),
    province: z.string().nullable().default(null),
    landOffice: z.string().nullable().default(null),
    dopaSubDistrict: z.string().nullable().default(null),
    dopaDistrict: z.string().nullable().default(null),
    dopaProvince: z.string().nullable().default(null),
    ownerName: z.string().nullable().default(null),
    isOwnerVerified: z.boolean().nullable().default(null),
    buildingConditionType: z.string().nullable().default(null),
    buildingConditionTypeOther: z.string().nullable().default(null),
    obligationType: z.array(z.string()).nullable().default(null),
    obligationDetails: z.string().nullable().default(null),
    mortgageDetails: z.string().nullable().default(null),
    documentValidationResultType: z.string().nullable().default(null),
    locationType: z.string().nullable().default(null),
    locationRemark: z.string().nullable().default(null),
    street: z.string().nullable().default(null),
    soi: z.string().nullable().default(null),
    distanceFromMainRoad: z.number().nullable().default(null),
    carriagewayWidth: z.number().nullable().default(null),
    rightOfWayWidth: z.number().nullable().default(null),
    numberOfLanes: z.number().int().nullable().default(null),
    roadSurfaceType: z.string().nullable().default(null),
    roadSurfaceTypeOther: z.string().nullable().default(null),
    publicUtilityType: z.array(z.string()).nullable().default(null),
    publicUtilityTypeOther: z.string().nullable().default(null),
    landEntranceExitType: z.array(z.string()).nullable().default(null),
    landEntranceExitTypeOther: z.string().nullable().default(null),
    landFillType: z.string().nullable().default(null),
    landFillTypeOther: z.string().nullable().default(null),
    urbanPlanningType: z.string().nullable().default(null),
    urbanPlanningColor: z.string().nullable().default(null),
    urbanPlanningColorOther: z.string().nullable().default(null),
    landUseType: z.array(z.string()).nullable().default(null),
    landUseTypeOther: z.string().nullable().default(null),
    decorationType: z.string().nullable().default(null),
    decorationTypeOther: z.string().nullable().default(null),
    buildingAge: z.number().int().nullable().default(null),
    constructionYear: z.number().int().nullable().default(null),
    numberOfFloors: z.number().nullable().default(null),
    buildingFormType: z.string().nullable().default(null),
    constructionMaterialType: z.string().nullable().default(null),
    roomLayoutType: z.string().nullable().default(null),
    roomLayoutTypeOther: z.string().nullable().default(null),
    locationViewType: z.array(z.string()).nullable().default(null),
    locationViewTypeOther: z.string().nullable().default(null),
    groundFloorMaterialType: z.string().nullable().default(null),
    groundFloorMaterialTypeOther: z.string().nullable().default(null),
    upperFloorMaterialType: z.string().nullable().default(null),
    upperFloorMaterialTypeOther: z.string().nullable().default(null),
    bathroomFloorMaterialType: z.string().nullable().default(null),
    bathroomFloorMaterialTypeOther: z.string().nullable().default(null),
    roofType: z.array(z.string()).nullable().default(null),
    roofTypeOther: z.string().nullable().default(null),
    areaDetails: z.array(CondoAppraisalAreaDetailDto).nullable().default(null),
    totalBuildingArea: z.number().nullable().default(null),
    isExpropriated: z.boolean().nullable().default(null),
    expropriationRemark: z.string().nullable().default(null),
    isInExpropriationLine: z.boolean().nullable().default(null),
    expropriationLineRemark: z.string().nullable().default(null),
    royalDecree: z.string().nullable().default(null),
    otherLegalLimitations: z.string().nullable().default(null),
    isForestBoundary: z.boolean().nullable().default(null),
    forestBoundaryRemark: z.string().nullable().default(null),
    hasFloodProblem: z.boolean().nullable().default(null),
    floodProblemRemark: z.string().nullable().default(null),
    hasPollutionProblem: z.boolean().nullable().default(null),
    pollutionType: z.array(z.string()).nullable().default(null),
    pollutionTypeOther: z.string().nullable().default(null),
    pollutionProblemRemark: z.string().nullable().default(null),
    hasOtherEnvironmentProblem: z.boolean().nullable().default(null),
    otherEnvironmentProblemRemark: z.string().nullable().default(null),
    roadPassInFrontOfLand: z.string().nullable().default(null),
    transportationAccessType: z.array(z.string()).nullable().default(null),
    transportationAccessTypeOther: z.string().nullable().default(null),
    facilityType: z.array(z.string()).nullable().default(null),
    facilityTypeOther: z.string().nullable().default(null),
    environmentType: z.array(z.string()).nullable().default(null),
    environmentTypeOther: z.string().nullable().default(null),
    isMissingFromSurvey: z.boolean().nullable().default(null),
    governmentPricePerSqm: z.number().nullable().default(null),
    governmentPrice: z.number().nullable().default(null),
    fireInsuranceCode: z.string().nullable().default(null),
    buildingInsurancePriceOverride: z.number().nullable().default(null),
    remark: z.string().nullable().default(null),
    constructionInspection: ConstructionInspectionData,
    isRentedOut: z.boolean().nullable().default(null),
    leaseAgreement: LeaseAgreementData,
    rentalInfo: RentalInfoData,
  })
  .partial()
  .passthrough();
const GetCondoPropertyResponse = z
  .object({
    propertyId: z.string().uuid(),
    appraisalId: z.string().uuid(),
    sequenceNumber: z.number().int(),
    propertyType: z.string(),
    description: z.string().nullable(),
    detailId: z.string().uuid(),
    propertyName: z.string().nullable(),
    condoName: z.string().nullable(),
    buildingNumber: z.string().nullable(),
    modelName: z.string().nullable(),
    titleNumber: z.string().nullable(),
    condoRegistrationNumber: z.string().nullable(),
    roomNumber: z.string().nullable(),
    floorNumber: z.string().nullable(),
    usableArea: z.number().nullable(),
    isUnderConstruction: z.boolean().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    subDistrict: z.string().nullable(),
    district: z.string().nullable(),
    province: z.string().nullable(),
    landOffice: z.string().nullable(),
    dopaSubDistrict: z.string().nullable(),
    dopaDistrict: z.string().nullable(),
    dopaProvince: z.string().nullable(),
    ownerName: z.string().nullable(),
    isOwnerVerified: z.boolean().nullable(),
    buildingConditionType: z.string().nullable(),
    buildingConditionTypeOther: z.string().nullable(),
    obligationType: z.array(z.string()).nullable(),
    obligationDetails: z.string().nullable(),
    mortgageDetails: z.string().nullable(),
    documentValidationResultType: z.string().nullable(),
    locationType: z.string().nullable(),
    locationRemark: z.string().nullable(),
    street: z.string().nullable(),
    soi: z.string().nullable(),
    distanceFromMainRoad: z.number().nullable(),
    carriagewayWidth: z.number().nullable(),
    rightOfWayWidth: z.number().nullable(),
    numberOfLanes: z.number().int().nullable(),
    roadSurfaceType: z.string().nullable(),
    roadSurfaceTypeOther: z.string().nullable(),
    publicUtilityType: z.array(z.string()).nullable(),
    publicUtilityTypeOther: z.string().nullable(),
    landEntranceExitType: z.array(z.string()).nullable(),
    landEntranceExitTypeOther: z.string().nullable(),
    landFillType: z.string().nullable(),
    landFillTypeOther: z.string().nullable(),
    urbanPlanningType: z.string().nullable(),
    urbanPlanningColor: z.string().nullable(),
    urbanPlanningColorOther: z.string().nullable(),
    landUseType: z.array(z.string()).nullable(),
    landUseTypeOther: z.string().nullable(),
    decorationType: z.string().nullable(),
    decorationTypeOther: z.string().nullable(),
    buildingAge: z.number().int().nullable(),
    numberOfFloors: z.number().nullable(),
    buildingFormType: z.string().nullable(),
    constructionMaterialType: z.string().nullable(),
    roomLayoutType: z.string().nullable(),
    roomLayoutTypeOther: z.string().nullable(),
    locationViewType: z.array(z.string()).nullable(),
    locationViewTypeOther: z.string().nullable(),
    groundFloorMaterialType: z.string().nullable(),
    groundFloorMaterialTypeOther: z.string().nullable(),
    upperFloorMaterialType: z.string().nullable(),
    upperFloorMaterialTypeOther: z.string().nullable(),
    bathroomFloorMaterialType: z.string().nullable(),
    bathroomFloorMaterialTypeOther: z.string().nullable(),
    roofType: z.array(z.string()).nullable(),
    roofTypeOther: z.string().nullable(),
    areaDetails: z.array(CondoAppraisalAreaDetailDto).nullable(),
    totalBuildingArea: z.number().nullable(),
    isExpropriated: z.boolean().nullable(),
    expropriationRemark: z.string().nullable(),
    isInExpropriationLine: z.boolean().nullable(),
    expropriationLineRemark: z.string().nullable(),
    royalDecree: z.string().nullable(),
    otherLegalLimitations: z.string().nullable(),
    isForestBoundary: z.boolean().nullable(),
    forestBoundaryRemark: z.string().nullable(),
    hasFloodProblem: z.boolean().nullable(),
    floodProblemRemark: z.string().nullable(),
    hasPollutionProblem: z.boolean().nullable(),
    pollutionType: z.array(z.string()).nullable(),
    pollutionTypeOther: z.string().nullable(),
    pollutionProblemRemark: z.string().nullable(),
    hasOtherEnvironmentProblem: z.boolean().nullable(),
    otherEnvironmentProblemRemark: z.string().nullable(),
    roadPassInFrontOfLand: z.string().nullable(),
    transportationAccessType: z.array(z.string()).nullable(),
    transportationAccessTypeOther: z.string().nullable(),
    facilityType: z.array(z.string()).nullable(),
    facilityTypeOther: z.string().nullable(),
    environmentType: z.array(z.string()).nullable(),
    environmentTypeOther: z.string().nullable(),
    isMissingFromSurvey: z.boolean().nullable(),
    governmentPricePerSqm: z.number().nullable(),
    governmentPrice: z.number().nullable(),
    fireInsuranceCode: z.string().nullable(),
    buildingInsurancePrice: z.number().nullable(),
    buildingInsurancePriceOverride: z.number().nullable(),
    remark: z.string().nullable(),
    constructionInspection: ConstructionInspectionDto,
    isRentedOut: z.boolean().nullable(),
    leaseAgreement: LeaseAgreementDetailDto,
    rentalInfo: RentalInfoDto,
  })
  .passthrough();
const UpdateBuildingPropertyRequest = z
  .object({
    propertyName: z.string().nullable().default(null),
    buildingNumber: z.string().nullable().default(null),
    modelName: z.string().nullable().default(null),
    builtOnTitleNumber: z.string().nullable().default(null),
    ownerNameBuilding: z.string().nullable().default(null),
    isOwnerVerifiedBuilding: z.boolean().nullable().default(null),
    houseNumber: z.string().nullable().default(null),
    houseNumberStatus: z.string().nullable().default(null),
    buildingConditionType: z.string().nullable().default(null),
    buildingConditionTypeOther: z.string().nullable().default(null),
    isUnderConstruction: z.boolean().nullable().default(null),
    constructionLicenseExpirationDate: z
      .string()
      .datetime({ offset: true })
      .nullable()
      .default(null),
    constructionLicenseNumber: z.string().nullable().default(null),
    isAppraisable: z.boolean().nullable().default(null),
    notAppraisableReason: z.string().nullable().default(null),
    obligationType: z.array(z.string()).nullable().default(null),
    obligationDetails: z.string().nullable().default(null),
    mortgageDetails: z.string().nullable().default(null),
    buildingType: z.string().nullable().default(null),
    buildingTypeOther: z.string().nullable().default(null),
    numberOfFloors: z.number().nullable().default(null),
    decorationType: z.string().nullable().default(null),
    decorationTypeOther: z.string().nullable().default(null),
    isEncroachingOthers: z.boolean().nullable().default(null),
    encroachingOthersRemark: z.string().nullable().default(null),
    encroachingOthersArea: z.number().nullable().default(null),
    buildingMaterialType: z.string().nullable().default(null),
    buildingStyleType: z.string().nullable().default(null),
    buildingStyleTypeOther: z.string().nullable().default(null),
    isResidential: z.boolean().nullable().default(null),
    buildingAge: z.number().int().nullable().default(null),
    constructionYear: z.number().int().nullable().default(null),
    residentialRemark: z.string().nullable().default(null),
    constructionStyleType: z.string().nullable().default(null),
    constructionStyleRemark: z.string().nullable().default(null),
    structureType: z.array(z.string()).nullable().default(null),
    structureTypeOther: z.string().nullable().default(null),
    roofFrameType: z.array(z.string()).nullable().default(null),
    roofFrameTypeOther: z.string().nullable().default(null),
    roofType: z.array(z.string()).nullable().default(null),
    roofTypeOther: z.string().nullable().default(null),
    ceilingType: z.array(z.string()).nullable().default(null),
    ceilingTypeOther: z.string().nullable().default(null),
    interiorWallType: z.array(z.string()).nullable().default(null),
    interiorWallTypeOther: z.string().nullable().default(null),
    exteriorWallType: z.array(z.string()).nullable().default(null),
    exteriorWallTypeOther: z.string().nullable().default(null),
    fenceType: z.array(z.string()).nullable().default(null),
    fenceTypeOther: z.string().nullable().default(null),
    constructionType: z.string().nullable().default(null),
    constructionTypeOther: z.string().nullable().default(null),
    buildingWidth: z.number().nullable().default(null),
    buildingLength: z.number().nullable().default(null),
    spaceDivision: z.string().nullable().default(null),
    maintenanceType: z.string().nullable().default(null),
    maintenanceTypeOther: z.string().nullable().default(null),
    doorType: z.array(z.string()).nullable().default(null),
    doorTypeOther: z.string().nullable().default(null),
    windowType: z.array(z.string()).nullable().default(null),
    windowTypeOther: z.string().nullable().default(null),
    sanitaryType: z.array(z.string()).nullable().default(null),
    sanitaryTypeOther: z.string().nullable().default(null),
    buildingSystemType: z.array(z.string()).nullable().default(null),
    buildingSystemTypeOther: z.string().nullable().default(null),
    utilizationType: z.string().nullable().default(null),
    utilizationTypeOther: z.string().nullable().default(null),
    totalBuildingArea: z.number().nullable().default(null),
    buildingCostValue: z.number().nullable().default(null),
    buildingInsurancePrice: z.number().nullable().default(null),
    remark: z.string().nullable().default(null),
    depreciationDetails: z.array(DepreciationItemData).nullable().default(null),
    surfaces: z.array(SurfaceItemData).nullable().default(null),
    constructionInspection: ConstructionInspectionData.nullable().default(null),
  })
  .partial()
  .passthrough();
const GetBuildingPropertyResponse = z
  .object({
    propertyId: z.string().uuid(),
    appraisalId: z.string().uuid(),
    sequenceNumber: z.number().int(),
    propertyType: z.string(),
    description: z.string().nullable(),
    detailId: z.string().uuid(),
    propertyName: z.string().nullable(),
    buildingNumber: z.string().nullable(),
    modelName: z.string().nullable(),
    builtOnTitleNumber: z.string().nullable(),
    ownerName: z.string().nullable(),
    isOwnerVerified: z.boolean(),
    houseNumber: z.string().nullable(),
    houseNumberStatus: z.string().nullable(),
    buildingConditionType: z.string().nullable(),
    buildingConditionTypeOther: z.string().nullable(),
    isUnderConstruction: z.boolean(),
    constructionLicenseExpirationDate: z.string().datetime({ offset: true }).nullable(),
    constructionLicenseNumber: z.string().nullable(),
    isAppraisable: z.boolean().nullable(),
    notAppraisableReason: z.string().nullable(),
    obligationType: z.array(z.string()).nullable(),
    obligationDetails: z.string().nullable(),
    mortgageDetails: z.string().nullable(),
    buildingType: z.string().nullable(),
    buildingTypeOther: z.string().nullable(),
    numberOfFloors: z.number().nullable(),
    decorationType: z.string().nullable(),
    decorationTypeOther: z.string().nullable(),
    isEncroachingOthers: z.boolean(),
    encroachingOthersRemark: z.string().nullable(),
    encroachingOthersArea: z.number().nullable(),
    buildingMaterialType: z.string().nullable(),
    buildingStyleType: z.string().nullable(),
    buildingStyleTypeOther: z.string().nullable(),
    isResidential: z.boolean(),
    buildingAge: z.number().int().nullable(),
    constructionYear: z.number().int().nullable(),
    residentialRemark: z.string().nullable(),
    constructionStyleType: z.string().nullable(),
    constructionStyleRemark: z.string().nullable(),
    structureType: z.array(z.string()).nullable(),
    structureTypeOther: z.string().nullable(),
    roofFrameType: z.array(z.string()).nullable(),
    roofFrameTypeOther: z.string().nullable(),
    roofType: z.array(z.string()).nullable(),
    roofTypeOther: z.string().nullable(),
    ceilingType: z.array(z.string()).nullable(),
    ceilingTypeOther: z.string().nullable(),
    interiorWallType: z.array(z.string()).nullable(),
    interiorWallTypeOther: z.string().nullable(),
    exteriorWallType: z.array(z.string()).nullable(),
    exteriorWallTypeOther: z.string().nullable(),
    fenceType: z.array(z.string()).nullable(),
    fenceTypeOther: z.string().nullable(),
    constructionType: z.string().nullable(),
    constructionTypeOther: z.string().nullable(),
    buildingWidth: z.number().nullable(),
    buildingLength: z.number().nullable(),
    spaceDivision: z.string().nullable(),
    maintenanceType: z.string().nullable(),
    maintenanceTypeOther: z.string().nullable(),
    doorType: z.array(z.string()).nullable(),
    doorTypeOther: z.string().nullable(),
    windowType: z.array(z.string()).nullable(),
    windowTypeOther: z.string().nullable(),
    sanitaryType: z.array(z.string()).nullable(),
    sanitaryTypeOther: z.string().nullable(),
    buildingSystemType: z.array(z.string()).nullable(),
    buildingSystemTypeOther: z.string().nullable(),
    utilizationType: z.string().nullable(),
    utilizationTypeOther: z.string().nullable(),
    totalBuildingArea: z.number().nullable(),
    buildingCostValue: z.number().nullable(),
    buildingInsurancePrice: z.number().nullable(),
    remark: z.string().nullable(),
    depreciationDetails: z.array(BuildingAppraisalDepreciationDetailDto),
    surfaces: z.array(BuildingAppraisalSurfaceDto),
    constructionInspection: ConstructionInspectionDto.nullable(),
  })
  .passthrough();
const UpdateAppendixLayoutRequest = z.object({ layoutColumns: z.number().int() }).passthrough();
const UpdateAppendixLayoutResponse = z
  .object({ appendixId: z.string().uuid(), layoutColumns: z.number().int() })
  .passthrough();
const UnsetPropertyThumbnailResult = z.object({ mappingId: z.string().uuid() }).passthrough();
const SetPropertyThumbnailResult = z.object({ mappingId: z.string().uuid() }).passthrough();
const LawAndRegulationImageInput = z
  .object({
    id: z.string().uuid().nullable(),
    galleryPhotoId: z.string().uuid(),
    displaySequence: z.number().int(),
    title: z.string().nullable(),
    description: z.string().nullable(),
  })
  .passthrough();
const LawAndRegulationItemInput = z
  .object({
    id: z.string().uuid().nullable(),
    headerCode: z.string(),
    remark: z.string().nullable(),
    images: z.array(LawAndRegulationImageInput),
  })
  .passthrough();
const SaveLawAndRegulationsRequest = z
  .object({ items: z.array(LawAndRegulationItemInput) })
  .passthrough();
const SaveLawAndRegulationsResponse = z
  .object({ appraisalId: z.string().uuid(), itemCount: z.number().int(), success: z.boolean() })
  .passthrough();
const LawAndRegulationImageDto = z
  .object({
    id: z.string().uuid(),
    galleryPhotoId: z.string().uuid(),
    displaySequence: z.number().int(),
    title: z.string().nullable(),
    description: z.string().nullable(),
  })
  .passthrough();
const LawAndRegulationDto = z
  .object({
    id: z.string().uuid(),
    headerCode: z.string(),
    remark: z.string().nullable(),
    images: z.array(LawAndRegulationImageDto),
  })
  .passthrough();
const GetLawAndRegulationsResult = z.object({ items: z.array(LawAndRegulationDto) }).passthrough();
const ReorderPropertiesInGroupRequest = z
  .object({ orderedPropertyIds: z.array(z.string().uuid()) })
  .passthrough();
const ReorderPropertiesInGroupResponse = z.object({ success: z.boolean() }).passthrough();
const RemovePropertyFromGroupResponse = z.object({ success: z.boolean() }).passthrough();
const RemoveAppendixDocumentResponse = z.object({ success: z.boolean() }).passthrough();
const MovePropertyToGroupRequest = z
  .object({ targetGroupId: z.string().uuid(), targetPosition: z.number().int().nullable() })
  .passthrough();
const MovePropertyToGroupResponse = z.object({ success: z.boolean() }).passthrough();
const LinkPhotoToPropertyRequest = z
  .object({
    appraisalPropertyId: z.string().uuid(),
    photoPurpose: z.string(),
    sectionReference: z.string().nullable(),
    linkedBy: z.string(),
  })
  .passthrough();
const LinkPhotoToPropertyResponse = z.object({ mappingId: z.string().uuid() }).passthrough();
const LinkAppraisalComparableRequest = z
  .object({
    marketComparableId: z.string().uuid(),
    sequenceNumber: z.number().int(),
    originalPricePerUnit: z.number(),
    weight: z.number().nullish().default(null),
    selectionReason: z.string().nullish().default(null),
    notes: z.string().nullish().default(null),
  })
  .passthrough();
const LinkAppraisalComparableResponse = z
  .object({
    id: z.string().uuid(),
    sequenceNumber: z.number().int(),
    originalPricePerUnit: z.number(),
    weight: z.number(),
  })
  .passthrough();
const ComparableAdjustmentDto = z
  .object({
    id: z.string().uuid(),
    appraisalComparableId: z.string().uuid(),
    adjustmentCategory: z.string(),
    adjustmentType: z.string(),
    adjustmentPercent: z.number(),
    adjustmentDirection: z.string(),
    subjectValue: z.string().nullable(),
    comparableValue: z.string().nullable(),
    justification: z.string().nullable(),
  })
  .partial()
  .passthrough();
const AppraisalComparableDto = z
  .object({
    id: z.string().uuid(),
    appraisalId: z.string().uuid(),
    marketComparableId: z.string().uuid(),
    sequenceNumber: z.number().int(),
    weight: z.number(),
    originalPricePerUnit: z.number(),
    adjustedPricePerUnit: z.number(),
    totalAdjustmentPct: z.number(),
    weightedValue: z.number(),
    selectionReason: z.string().nullable(),
    notes: z.string().nullable(),
    comparableNumber: z.string(),
    comparablePropertyType: z.string(),
    comparableSurveyName: z.string(),
    comparableInfoDateTime: z.string().datetime({ offset: true }).nullable(),
    comparableSourceInfo: z.string().nullable(),
    comparableOfferPrice: z.number().nullable(),
    comparableOfferPriceAdjustmentPercent: z.number().nullable(),
    comparableOfferPriceAdjustmentAmount: z.number().nullable(),
    comparableSalePrice: z.number().nullable(),
    comparableSaleDate: z.string().datetime({ offset: true }).nullable(),
    comparableOfferPriceUnit: z.string().nullable(),
    comparableSalePriceUnit: z.string().nullable(),
    comparableLatitude: z.number().nullable(),
    comparableLongitude: z.number().nullable(),
    comparableLandAreaSqWa: z.number().nullable(),
    comparablePlotLocation: z.string().nullable(),
    comparableThumbnailDocumentId: z.string().uuid().nullable(),
    usedInMethods: z.string().nullable(),
    adjustments: z.array(ComparableAdjustmentDto),
  })
  .partial()
  .passthrough();
const GetAppraisalComparablesResponse = z
  .object({ comparables: z.array(AppraisalComparableDto) })
  .passthrough();
const PropertyGroupDto = z
  .object({
    id: z.string().uuid(),
    groupNumber: z.number().int(),
    groupName: z.string(),
    description: z.string().nullable(),
    propertyCount: z.number().int(),
  })
  .passthrough();
const GetPropertyGroupsResponse = z.object({ groups: z.array(PropertyGroupDto) }).passthrough();
const CreatePropertyGroupRequest = z
  .object({ groupName: z.string(), description: z.string().nullish().default(null) })
  .passthrough();
const CreatePropertyGroupResponse = z
  .object({ id: z.string().uuid(), groupNumber: z.number().int() })
  .passthrough();
const TopicPhotoDto = z
  .object({
    id: z.string().uuid(),
    documentId: z.string().uuid(),
    photoNumber: z.number().int(),
    caption: z.string().nullable(),
  })
  .passthrough();
const PhotoTopicDto = z
  .object({
    id: z.string().uuid(),
    topicName: z.string(),
    sortOrder: z.number().int(),
    displayColumns: z.number().int(),
    photoCount: z.number().int(),
    photos: z.array(TopicPhotoDto),
  })
  .passthrough();
const GetPhotoTopicsResult = z.object({ topics: z.array(PhotoTopicDto) }).passthrough();
const CreatePhotoTopicRequest = z
  .object({
    topicName: z.string(),
    sortOrder: z.number().int(),
    displayColumns: z.number().int().optional().default(1),
  })
  .passthrough();
const CreatePhotoTopicResult = z.object({ id: z.string().uuid() }).passthrough();
const GetMachinerySummaryResponse = z
  .object({
    summaryId: z.string().uuid(),
    appraisalId: z.string().uuid(),
    inIndustrial: z.string().nullable(),
    surveyedNumber: z.number().int().nullable(),
    appraisalNumber: z.number().int().nullable(),
    installedAndUseCount: z.number().int().nullable(),
    appraisalScrapCount: z.number().int().nullable(),
    appraisedByDocumentCount: z.number().int().nullable(),
    notInstalledCount: z.number().int().nullable(),
    maintenance: z.string().nullable(),
    exterior: z.string().nullable(),
    performance: z.string().nullable(),
    marketDemandAvailable: z.boolean().nullable(),
    marketDemand: z.string().nullable(),
    proprietor: z.string().nullable(),
    owner: z.string().nullable(),
    machineAddress: z.string().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    obligation: z.string().nullable(),
    other: z.string().nullable(),
  })
  .passthrough();
const CreateOrUpdateMachinerySummaryRequest = z
  .object({
    inIndustrial: z.string().nullable().default(null),
    surveyedNumber: z.number().int().nullable().default(null),
    appraisalNumber: z.number().int().nullable().default(null),
    installedAndUseCount: z.number().int().nullable().default(null),
    appraisalScrapCount: z.number().int().nullable().default(null),
    appraisedByDocumentCount: z.number().int().nullable().default(null),
    notInstalledCount: z.number().int().nullable().default(null),
    maintenance: z.string().nullable().default(null),
    exterior: z.string().nullable().default(null),
    performance: z.string().nullable().default(null),
    marketDemandAvailable: z.boolean().nullable().default(null),
    marketDemand: z.string().nullable().default(null),
    proprietor: z.string().nullable().default(null),
    owner: z.string().nullable().default(null),
    machineAddress: z.string().nullable().default(null),
    latitude: z.number().nullable().default(null),
    longitude: z.number().nullable().default(null),
    obligation: z.string().nullable().default(null),
    other: z.string().nullable().default(null),
  })
  .partial()
  .passthrough();
const CreateOrUpdateMachinerySummaryResponse = z
  .object({ summaryId: z.string().uuid() })
  .passthrough();
const GalleryPhotoDto = z
  .object({
    id: z.string().uuid(),
    documentId: z.string().uuid(),
    photoNumber: z.number().int(),
    photoType: z.string(),
    photoCategory: z.string().nullable(),
    caption: z.string().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    capturedAt: z.string().datetime({ offset: true }).nullable(),
    uploadedAt: z.string().datetime({ offset: true }),
    isInUse: z.boolean(),
    photoTopicIds: z.array(z.string().uuid()),
    fileName: z.string().nullable(),
    filePath: z.string().nullable(),
    fileExtension: z.string().nullable(),
    mimeType: z.string().nullable(),
    fileSizeBytes: z.number().int().nullable(),
    uploadedByName: z.string().nullable(),
  })
  .passthrough();
const GetGalleryPhotosResult = z.object({ photos: z.array(GalleryPhotoDto) }).passthrough();
const AddGalleryPhotoRequest = z
  .object({
    documentId: z.string().uuid(),
    photoType: z.string(),
    uploadedBy: z.string(),
    photoCategory: z.string().nullish().default(null),
    caption: z.string().nullish().default(null),
    latitude: z.number().nullish().default(null),
    longitude: z.number().nullish().default(null),
    capturedAt: z.string().datetime({ offset: true }).nullish().default(null),
    photoTopicIds: z.array(z.string().uuid()).nullish().default(null),
    fileName: z.string().nullish().default(null),
    filePath: z.string().nullish().default(null),
    fileExtension: z.string().nullish().default(null),
    mimeType: z.string().nullish().default(null),
    fileSizeBytes: z.number().int().nullish().default(null),
    uploadedByName: z.string().nullish().default(null),
  })
  .passthrough();
const AddGalleryPhotoResponse = z
  .object({ id: z.string().uuid(), photoNumber: z.number().int() })
  .passthrough();
const AppraisalDto = z
  .object({
    id: z.string().uuid(),
    appraisalNumber: z.string().nullable(),
    requestId: z.string().uuid(),
    status: z.string(),
    appraisalType: z.string(),
    priority: z.string(),
    slaDays: z.number().int().nullable(),
    slaDueDate: z.string().datetime({ offset: true }).nullable(),
    slaStatus: z.string().nullable(),
    propertyCount: z.number().int(),
    createdAt: z.string().datetime({ offset: true }).nullable(),
    appointmentDateTime: z.string().datetime({ offset: true }).nullable(),
    assigneeUserId: z.string().uuid().nullable(),
    assignmentStatus: z.string().nullable(),
    assignedDate: z.string().datetime({ offset: true }).nullable(),
    province: z.string().nullable(),
  })
  .partial()
  .passthrough();
const PaginatedResultOfAppraisalDto = z
  .object({
    items: z.array(AppraisalDto),
    count: z.number().int(),
    pageNumber: z.number().int(),
    pageSize: z.number().int(),
  })
  .passthrough();
const GetAppraisalsResponse = z.object({ result: PaginatedResultOfAppraisalDto }).passthrough();
const CreateAppraisalRequest = z
  .object({
    requestId: z.string().uuid(),
    appraisalType: z.string(),
    priority: z.string(),
    slaDays: z.number().int().nullish().default(null),
  })
  .passthrough();
const CreateAppraisalResponse = z.object({ id: z.string().uuid() }).passthrough();
const GetAppraisalByIdResponse = z
  .object({
    id: z.string().uuid(),
    appraisalNumber: z.string().nullable(),
    requestId: z.string().uuid(),
    status: z.string(),
    appraisalType: z.string(),
    priority: z.string(),
    isPma: z.boolean(),
    isBlock: z.boolean(),
    blockProjectType: z.string().nullable(),
    slaDays: z.number().int().nullable(),
    slaDueDate: z.string().datetime({ offset: true }).nullable(),
    slaStatus: z.string().nullable(),
    actualDaysToComplete: z.number().int().nullable(),
    isWithinSLA: z.boolean().nullable(),
    isSuspended: z.boolean(),
    propertyCount: z.number().int(),
    groupCount: z.number().int(),
    assignmentCount: z.number().int(),
    companyName: z.string().nullable(),
    appraiserName: z.string().nullable(),
    appraisalDate: z.string().datetime({ offset: true }).nullable(),
    appraisalValue: z.number().nullable(),
    createdOn: z.string().datetime({ offset: true }).nullable(),
    createdBy: z.string().nullable(),
    updatedOn: z.string().datetime({ offset: true }).nullable(),
    updatedBy: z.string().nullable(),
  })
  .partial()
  .passthrough();
const AppendixDocumentResponse = z
  .object({
    id: z.string().uuid(),
    galleryPhotoId: z.string().uuid(),
    documentId: z.string().uuid(),
    displaySequence: z.number().int(),
    fileName: z.string().nullable(),
    filePath: z.string().nullable(),
    fileExtension: z.string().nullable(),
    mimeType: z.string().nullable(),
    fileSizeBytes: z.number().int().nullable(),
  })
  .passthrough();
const AppraisalAppendixResponse = z
  .object({
    id: z.string().uuid(),
    appendixTypeId: z.string().uuid(),
    appendixTypeCode: z.string(),
    appendixTypeName: z.string(),
    sortOrder: z.number().int(),
    layoutColumns: z.number().int(),
    documents: z.array(AppendixDocumentResponse),
  })
  .passthrough();
const GetAppraisalAppendicesResponse = z
  .object({ items: z.array(AppraisalAppendixResponse) })
  .passthrough();
const CreateVesselPropertyRequest = z
  .object({
    ownerName: z.string(),
    propertyName: z.string().nullish().default(null),
    vesselName: z.string().nullish().default(null),
    engineNo: z.string().nullish().default(null),
    registrationNumber: z.string().nullish().default(null),
    registrationDate: z.string().datetime({ offset: true }).nullish().default(null),
    description: z.string().nullish().default(null),
    brand: z.string().nullish().default(null),
    model: z.string().nullish().default(null),
    yearOfManufacture: z.number().int().nullish().default(null),
    placeOfManufacture: z.string().nullish().default(null),
    vesselType: z.string().nullish().default(null),
    classOfVessel: z.string().nullish().default(null),
    purchaseDate: z.string().datetime({ offset: true }).nullish().default(null),
    purchasePrice: z.number().nullish().default(null),
    engineCapacity: z.string().nullish().default(null),
    width: z.number().nullish().default(null),
    length: z.number().nullish().default(null),
    height: z.number().nullish().default(null),
    grossTonnage: z.number().nullish().default(null),
    netTonnage: z.number().nullish().default(null),
    energyUse: z.string().nullish().default(null),
    energyUseRemark: z.string().nullish().default(null),
    isOwnerVerified: z.boolean().nullish().default(null),
    canUse: z.boolean().nullish().default(null),
    formerName: z.string().nullish().default(null),
    vesselCurrentName: z.string().nullish().default(null),
    location: z.string().nullish().default(null),
    conditionUse: z.string().nullish().default(null),
    vesselCondition: z.string().nullish().default(null),
    vesselAge: z.number().int().nullish().default(null),
    vesselEfficiency: z.string().nullish().default(null),
    vesselTechnology: z.string().nullish().default(null),
    usePurpose: z.string().nullish().default(null),
    vesselPart: z.string().nullish().default(null),
    remark: z.string().nullish().default(null),
    other: z.string().nullish().default(null),
    appraiserOpinion: z.string().nullish().default(null),
  })
  .passthrough();
const CreateVesselPropertyResponse = z
  .object({ propertyId: z.string().uuid(), detailId: z.string().uuid() })
  .passthrough();
const CreateVehiclePropertyRequest = z
  .object({
    ownerName: z.string(),
    propertyName: z.string().nullish().default(null),
    vehicleName: z.string().nullish().default(null),
    engineNo: z.string().nullish().default(null),
    chassisNo: z.string().nullish().default(null),
    registrationNumber: z.string().nullish().default(null),
    description: z.string().nullish().default(null),
    brand: z.string().nullish().default(null),
    model: z.string().nullish().default(null),
    yearOfManufacture: z.number().int().nullish().default(null),
    countryOfManufacture: z.string().nullish().default(null),
    purchaseDate: z.string().datetime({ offset: true }).nullish().default(null),
    purchasePrice: z.number().nullish().default(null),
    capacity: z.string().nullish().default(null),
    width: z.number().nullish().default(null),
    length: z.number().nullish().default(null),
    height: z.number().nullish().default(null),
    energyUse: z.string().nullish().default(null),
    energyUseRemark: z.string().nullish().default(null),
    isOwnerVerified: z.boolean().nullish().default(null),
    canUse: z.boolean().nullish().default(null),
    location: z.string().nullish().default(null),
    conditionUse: z.string().nullish().default(null),
    vehicleCondition: z.string().nullish().default(null),
    vehicleAge: z.number().int().nullish().default(null),
    vehicleEfficiency: z.string().nullish().default(null),
    vehicleTechnology: z.string().nullish().default(null),
    usePurpose: z.string().nullish().default(null),
    vehiclePart: z.string().nullish().default(null),
    remark: z.string().nullish().default(null),
    other: z.string().nullish().default(null),
    appraiserOpinion: z.string().nullish().default(null),
  })
  .passthrough();
const CreateVehiclePropertyResponse = z
  .object({ propertyId: z.string().uuid(), detailId: z.string().uuid() })
  .passthrough();
const CreateMachineryPropertyRequest = z
  .object({
    ownerName: z.string(),
    propertyName: z.string().nullish().default(null),
    machineName: z.string().nullish().default(null),
    engineNo: z.string().nullish().default(null),
    chassisNo: z.string().nullish().default(null),
    registrationNumber: z.string().nullish().default(null),
    installationStatus: z.string().nullish().default(null),
    machineType: z.string().nullish().default(null),
    registrationStatus: z.boolean().nullish().default(null),
    invoiceNumber: z.string().nullish().default(null),
    isPriceCertified: z.boolean().nullish().default(null),
    description: z.string().nullish().default(null),
    brand: z.string().nullish().default(null),
    model: z.string().nullish().default(null),
    series: z.string().nullish().default(null),
    yearOfManufacture: z.number().int().nullish().default(null),
    manufacturer: z.string().nullish().default(null),
    purchaseDate: z.string().datetime({ offset: true }).nullish().default(null),
    purchasePrice: z.number().nullish().default(null),
    capacity: z.string().nullish().default(null),
    quantity: z.number().int().nullish().default(null),
    machineDimensions: z.string().nullish().default(null),
    width: z.number().nullish().default(null),
    length: z.number().nullish().default(null),
    height: z.number().nullish().default(null),
    energyUse: z.string().nullish().default(null),
    energyUseRemark: z.string().nullish().default(null),
    isOwnerVerified: z.boolean().nullish().default(null),
    isOperational: z.boolean().nullish().default(null),
    location: z.string().nullish().default(null),
    conditionUse: z.string().nullish().default(null),
    machineCondition: z.string().nullish().default(null),
    machineAge: z.number().int().nullish().default(null),
    machineEfficiency: z.string().nullish().default(null),
    machineTechnology: z.string().nullish().default(null),
    usagePurpose: z.string().nullish().default(null),
    machineParts: z.string().nullish().default(null),
    replacementValue: z.number().nullish().default(null),
    conditionValue: z.number().nullish().default(null),
    remark: z.string().nullish().default(null),
    other: z.string().nullish().default(null),
    appraiserOpinion: z.string().nullish().default(null),
  })
  .passthrough();
const CreateMachineryPropertyResponse = z
  .object({ propertyId: z.string().uuid(), detailId: z.string().uuid() })
  .passthrough();
const LandTitleItemRequest = z
  .object({
    titleNumber: z.string(),
    titleType: z.string(),
    bookNumber: z.string().nullish().default(null),
    pageNumber: z.string().nullish().default(null),
    landParcelNumber: z.string().nullish().default(null),
    surveyNumber: z.string().nullish().default(null),
    mapSheetNumber: z.string().nullish().default(null),
    rawang: z.string().nullish().default(null),
    aerialMapName: z.string().nullish().default(null),
    aerialMapNumber: z.string().nullish().default(null),
    rai: z.number().nullish().default(null),
    ngan: z.number().nullish().default(null),
    squareWa: z.number().nullish().default(null),
    boundaryMarkerType: z.string().nullish().default(null),
    boundaryMarkerRemark: z.string().nullish().default(null),
    documentValidationResultType: z.string().nullish().default(null),
    isMissingFromSurvey: z.boolean().nullish().default(null),
    governmentPricePerSqWa: z.number().nullish().default(null),
    governmentPrice: z.number().nullish().default(null),
    remark: z.string().nullish().default(null),
  })
  .passthrough();
const CreateLandPropertyRequest = z
  .object({
    ownerNameLand: z.string(),
    description: z.string().nullish().default(null),
    propertyName: z.string().nullish().default(null),
    landDescription: z.string().nullish().default(null),
    latitude: z.number().nullish().default(null),
    longitude: z.number().nullish().default(null),
    subDistrict: z.string().nullish().default(null),
    district: z.string().nullish().default(null),
    province: z.string().nullish().default(null),
    landOffice: z.string().nullish().default(null),
    dopaSubDistrict: z.string().nullish().default(null),
    dopaDistrict: z.string().nullish().default(null),
    dopaProvince: z.string().nullish().default(null),
    isOwnerVerifiedLand: z.boolean().nullish().default(null),
    obligationType: z.array(z.string()).nullish().default(null),
    obligationDetails: z.string().nullish().default(null),
    mortgageDetails: z.string().nullish().default(null),
    isLandLocationVerified: z.boolean().nullish().default(null),
    landCheckMethodType: z.array(z.string()).nullish().default(null),
    landCheckMethodTypeOther: z.string().nullish().default(null),
    landLocationRemark: z.string().nullish().default(null),
    street: z.string().nullish().default(null),
    soi: z.string().nullish().default(null),
    distanceFromMainRoad: z.number().nullish().default(null),
    village: z.string().nullish().default(null),
    addressLocation: z.string().nullish().default(null),
    landShapeType: z.string().nullish().default(null),
    landShapeTypeOther: z.string().nullish().default(null),
    developmentSuitabilityType: z.string().nullish().default(null),
    urbanPlanningType: z.string().nullish().default(null),
    urbanPlanningColor: z.string().nullish().default(null),
    urbanPlanningColorOther: z.string().nullish().default(null),
    landZoneType: z.array(z.string()).nullish().default(null),
    landZoneTypeOther: z.string().nullish().default(null),
    plotLocationType: z.array(z.string()).nullish().default(null),
    plotLocationTypeOther: z.string().nullish().default(null),
    landFillType: z.string().nullish().default(null),
    landFillTypeOther: z.string().nullish().default(null),
    landFillPercent: z.number().nullish().default(null),
    soilLevel: z.number().nullish().default(null),
    carriagewayWidth: z.number().nullish().default(null),
    rightOfWayWidth: z.number().nullish().default(null),
    numberOfLanes: z.number().int().nullish().default(null),
    roadFrontage: z.number().nullish().default(null),
    numberOfSidesFacingRoad: z.number().int().nullish().default(null),
    roadPassInFrontOfLand: z.string().nullish().default(null),
    landAccessibilityType: z.string().nullish().default(null),
    landAccessibilityRemark: z.string().nullish().default(null),
    roadSurfaceType: z.string().nullish().default(null),
    roadSurfaceTypeOther: z.string().nullish().default(null),
    hasElectricity: z.boolean().nullish().default(null),
    electricityDistance: z.number().nullish().default(null),
    publicUtilityType: z.array(z.string()).nullish().default(null),
    publicUtilityTypeOther: z.string().nullish().default(null),
    landUseType: z.array(z.string()).nullish().default(null),
    landUseTypeOther: z.string().nullish().default(null),
    landEntranceExitType: z.array(z.string()).nullish().default(null),
    landEntranceExitTypeOther: z.string().nullish().default(null),
    transportationAccessType: z.array(z.string()).nullish().default(null),
    transportationAccessTypeOther: z.string().nullish().default(null),
    environmentType: z.array(z.string()).nullish().default(null),
    environmentTypeOther: z.string().nullish().default(null),
    propertyAnticipationType: z.string().nullish().default(null),
    propertyAnticipationTypeOther: z.string().nullish().default(null),
    isExpropriated: z.boolean().nullish().default(null),
    expropriationRemark: z.string().nullish().default(null),
    isInExpropriationLine: z.boolean().nullish().default(null),
    expropriationLineRemark: z.string().nullish().default(null),
    royalDecree: z.string().nullish().default(null),
    isEncroached: z.boolean().nullish().default(null),
    encroachmentRemark: z.string().nullish().default(null),
    isLandlocked: z.boolean().nullish().default(null),
    landlockedRemark: z.string().nullish().default(null),
    isForestBoundary: z.boolean().nullish().default(null),
    forestBoundaryRemark: z.string().nullish().default(null),
    hasFloodProblem: z.boolean().nullish().default(null),
    floodProblemRemark: z.string().nullish().default(null),
    hasPollutionProblem: z.boolean().nullish().default(null),
    pollutionType: z.array(z.string()).nullish().default(null),
    pollutionTypeOther: z.string().nullish().default(null),
    pollutionProblemRemark: z.string().nullish().default(null),
    hasOtherEnvironmentProblem: z.boolean().nullish().default(null),
    otherEnvironmentProblemRemark: z.string().nullish().default(null),
    otherLegalLimitations: z.string().nullish().default(null),
    evictionType: z.array(z.string()).nullish().default(null),
    evictionTypeOther: z.string().nullish().default(null),
    evictionRemark: z.string().nullish().default(null),
    allocationType: z.string().nullish().default(null),
    northAdjacentArea: z.string().nullish().default(null),
    northBoundaryLength: z.number().nullish().default(null),
    southAdjacentArea: z.string().nullish().default(null),
    southBoundaryLength: z.number().nullish().default(null),
    eastAdjacentArea: z.string().nullish().default(null),
    eastBoundaryLength: z.number().nullish().default(null),
    westAdjacentArea: z.string().nullish().default(null),
    westBoundaryLength: z.number().nullish().default(null),
    pondArea: z.number().nullish().default(null),
    pondDepth: z.number().nullish().default(null),
    hasBuilding: z.boolean().nullish().default(null),
    hasBuildingOther: z.string().nullish().default(null),
    remark: z.string().nullish().default(null),
    titles: z.array(LandTitleItemRequest).nullish().default(null),
    landAreaDeductions: z.array(LandAreaDeductionRequest).nullish().default(null),
    isRentedOut: z.boolean().nullish().default(null),
    leaseAgreement: LeaseAgreementData,
    rentalInfo: RentalInfoData,
  })
  .passthrough();
const CreateLandPropertyResponse = z
  .object({ propertyId: z.string().uuid(), landDetailId: z.string().uuid() })
  .passthrough();
const CreateLandAndBuildingPropertyRequest = z
  .object({
    propertyName: z.string().nullable().default(null),
    landDescription: z.string().nullable().default(null),
    latitude: z.number().nullable().default(null),
    longitude: z.number().nullable().default(null),
    subDistrict: z.string().nullable().default(null),
    district: z.string().nullable().default(null),
    province: z.string().nullable().default(null),
    landOffice: z.string().nullable().default(null),
    dopaSubDistrict: z.string().nullable().default(null),
    dopaDistrict: z.string().nullable().default(null),
    dopaProvince: z.string().nullable().default(null),
    ownerNameLand: z.string().nullable().default(null),
    isOwnerVerifiedLand: z.boolean().nullable().default(null),
    obligationType: z.array(z.string()).nullable().default(null),
    obligationDetails: z.string().nullable().default(null),
    mortgageDetails: z.string().nullable().default(null),
    isLandLocationVerified: z.boolean().nullable().default(null),
    landCheckMethodType: z.array(z.string()).nullable().default(null),
    landCheckMethodTypeOther: z.string().nullable().default(null),
    landLocationRemark: z.string().nullable().default(null),
    street: z.string().nullable().default(null),
    soi: z.string().nullable().default(null),
    distanceFromMainRoad: z.number().nullable().default(null),
    village: z.string().nullable().default(null),
    addressLocation: z.string().nullable().default(null),
    landShapeType: z.string().nullable().default(null),
    landShapeTypeOther: z.string().nullable().default(null),
    developmentSuitabilityType: z.string().nullable().default(null),
    urbanPlanningType: z.string().nullable().default(null),
    urbanPlanningColor: z.string().nullable().default(null),
    urbanPlanningColorOther: z.string().nullable().default(null),
    landZoneType: z.array(z.string()).nullable().default(null),
    landZoneTypeOther: z.string().nullable().default(null),
    plotLocationType: z.array(z.string()).nullable().default(null),
    plotLocationTypeOther: z.string().nullable().default(null),
    landFillType: z.string().nullable().default(null),
    landFillTypeOther: z.string().nullable().default(null),
    landFillPercent: z.number().nullable().default(null),
    soilLevel: z.number().nullable().default(null),
    carriagewayWidth: z.number().nullable().default(null),
    rightOfWayWidth: z.number().nullable().default(null),
    numberOfLanes: z.number().int().nullable().default(null),
    roadFrontage: z.number().nullable().default(null),
    numberOfSidesFacingRoad: z.number().int().nullable().default(null),
    roadPassInFrontOfLand: z.string().nullable().default(null),
    landAccessibilityType: z.string().nullable().default(null),
    landAccessibilityRemark: z.string().nullable().default(null),
    roadSurfaceType: z.string().nullable().default(null),
    roadSurfaceTypeOther: z.string().nullable().default(null),
    hasElectricity: z.boolean().nullable().default(null),
    electricityDistance: z.number().nullable().default(null),
    publicUtilityType: z.array(z.string()).nullable().default(null),
    publicUtilityTypeOther: z.string().nullable().default(null),
    landUseType: z.array(z.string()).nullable().default(null),
    landUseTypeOther: z.string().nullable().default(null),
    landEntranceExitType: z.array(z.string()).nullable().default(null),
    landEntranceExitTypeOther: z.string().nullable().default(null),
    transportationAccessType: z.array(z.string()).nullable().default(null),
    transportationAccessTypeOther: z.string().nullable().default(null),
    environmentType: z.array(z.string()).nullable().default(null),
    environmentTypeOther: z.string().nullable().default(null),
    propertyAnticipationType: z.string().nullable().default(null),
    propertyAnticipationTypeOther: z.string().nullable().default(null),
    isExpropriated: z.boolean().nullable().default(null),
    expropriationRemark: z.string().nullable().default(null),
    isInExpropriationLine: z.boolean().nullable().default(null),
    expropriationLineRemark: z.string().nullable().default(null),
    royalDecree: z.string().nullable().default(null),
    isEncroached: z.boolean().nullable().default(null),
    encroachmentRemark: z.string().nullable().default(null),
    isLandlocked: z.boolean().nullable().default(null),
    landlockedRemark: z.string().nullable().default(null),
    isForestBoundary: z.boolean().nullable().default(null),
    forestBoundaryRemark: z.string().nullable().default(null),
    hasFloodProblem: z.boolean().nullable().default(null),
    floodProblemRemark: z.string().nullable().default(null),
    hasPollutionProblem: z.boolean().nullable().default(null),
    pollutionType: z.array(z.string()).nullable().default(null),
    pollutionTypeOther: z.string().nullable().default(null),
    pollutionProblemRemark: z.string().nullable().default(null),
    hasOtherEnvironmentProblem: z.boolean().nullable().default(null),
    otherEnvironmentProblemRemark: z.string().nullable().default(null),
    otherLegalLimitations: z.string().nullable().default(null),
    evictionType: z.array(z.string()).nullable().default(null),
    evictionTypeOther: z.string().nullable().default(null),
    evictionRemark: z.string().nullable().default(null),
    allocationType: z.string().nullable().default(null),
    northAdjacentArea: z.string().nullable().default(null),
    northBoundaryLength: z.number().nullable().default(null),
    southAdjacentArea: z.string().nullable().default(null),
    southBoundaryLength: z.number().nullable().default(null),
    eastAdjacentArea: z.string().nullable().default(null),
    eastBoundaryLength: z.number().nullable().default(null),
    westAdjacentArea: z.string().nullable().default(null),
    westBoundaryLength: z.number().nullable().default(null),
    pondArea: z.number().nullable().default(null),
    pondDepth: z.number().nullable().default(null),
    hasBuilding: z.boolean().nullable().default(null),
    hasBuildingOther: z.string().nullable().default(null),
    buildingNumber: z.string().nullable().default(null),
    modelName: z.string().nullable().default(null),
    builtOnTitleNumber: z.string().nullable().default(null),
    houseNumber: z.string().nullable().default(null),
    houseNumberStatus: z.string().nullable().default(null),
    ownerNameBuilding: z.string().nullable().default(null),
    isOwnerVerifiedBuilding: z.boolean().nullable().default(null),
    buildingType: z.string().nullable().default(null),
    buildingTypeOther: z.string().nullable().default(null),
    numberOfBuildings: z.number().int().nullable().default(null),
    buildingAge: z.number().int().nullable().default(null),
    constructionYear: z.number().int().nullable().default(null),
    residentialRemark: z.string().nullable().default(null),
    buildingConditionType: z.string().nullable().default(null),
    buildingConditionTypeOther: z.string().nullable().default(null),
    isUnderConstruction: z.boolean().nullable().default(null),
    constructionLicenseExpirationDate: z
      .string()
      .datetime({ offset: true })
      .nullable()
      .default(null),
    constructionLicenseNumber: z.string().nullable().default(null),
    isAppraisable: z.boolean().nullable().default(null),
    notAppraisableReason: z.string().nullable().default(null),
    maintenanceStatus: z.string().nullable().default(null),
    renovationHistory: z.string().nullable().default(null),
    totalBuildingArea: z.number().nullable().default(null),
    buildingAreaUnit: z.string().nullable().default(null),
    usableArea: z.number().nullable().default(null),
    numberOfFloors: z.number().nullable().default(null),
    buildingMaterialType: z.string().nullable().default(null),
    buildingStyleType: z.string().nullable().default(null),
    buildingStyleTypeOther: z.string().nullable().default(null),
    isResidential: z.boolean().nullable().default(null),
    constructionStyleType: z.string().nullable().default(null),
    constructionStyleRemark: z.string().nullable().default(null),
    constructionType: z.string().nullable().default(null),
    constructionTypeOther: z.string().nullable().default(null),
    buildingWidth: z.number().nullable().default(null),
    buildingLength: z.number().nullable().default(null),
    spaceDivision: z.string().nullable().default(null),
    maintenanceType: z.string().nullable().default(null),
    maintenanceTypeOther: z.string().nullable().default(null),
    doorType: z.array(z.string()).nullable().default(null),
    doorTypeOther: z.string().nullable().default(null),
    windowType: z.array(z.string()).nullable().default(null),
    windowTypeOther: z.string().nullable().default(null),
    sanitaryType: z.array(z.string()).nullable().default(null),
    sanitaryTypeOther: z.string().nullable().default(null),
    buildingSystemType: z.array(z.string()).nullable().default(null),
    buildingSystemTypeOther: z.string().nullable().default(null),
    structureType: z.array(z.string()).nullable().default(null),
    structureTypeOther: z.string().nullable().default(null),
    foundationType: z.string().nullable().default(null),
    roofFrameType: z.array(z.string()).nullable().default(null),
    roofFrameTypeOther: z.string().nullable().default(null),
    roofType: z.array(z.string()).nullable().default(null),
    roofTypeOther: z.string().nullable().default(null),
    roofMaterial: z.string().nullable().default(null),
    ceilingType: z.array(z.string()).nullable().default(null),
    ceilingTypeOther: z.string().nullable().default(null),
    interiorWallType: z.array(z.string()).nullable().default(null),
    interiorWallTypeOther: z.string().nullable().default(null),
    exteriorWallType: z.array(z.string()).nullable().default(null),
    exteriorWallTypeOther: z.string().nullable().default(null),
    wallMaterial: z.string().nullable().default(null),
    floorMaterial: z.string().nullable().default(null),
    fenceType: z.array(z.string()).nullable().default(null),
    fenceTypeOther: z.string().nullable().default(null),
    decorationType: z.string().nullable().default(null),
    decorationTypeOther: z.string().nullable().default(null),
    utilizationType: z.string().nullable().default(null),
    utilizationTypeOther: z.string().nullable().default(null),
    otherPurposeUsage: z.string().nullable().default(null),
    buildingPermitNumber: z.string().nullable().default(null),
    buildingPermitDate: z.string().datetime({ offset: true }).nullable().default(null),
    hasOccupancyPermit: z.boolean().nullable().default(null),
    buildingCostValue: z.number().nullable().default(null),
    buildingInsurancePrice: z.number().nullable().default(null),
    remark: z.string().nullable().default(null),
    titles: z.array(LandTitleItemRequest).nullable().default(null),
    landAreaDeductions: z.array(LandAreaDeductionRequest).nullable().default(null),
    depreciationDetails: z.array(DepreciationItemData).nullable().default(null),
    surfaces: z.array(SurfaceItemData).nullable().default(null),
    constructionInspection: ConstructionInspectionData.nullable().default(null),
    isRentedOut: z.boolean().nullable().default(null),
    leaseAgreement: LeaseAgreementData,
    rentalInfo: RentalInfoData,
  })
  .partial()
  .passthrough();
const CreateLandAndBuildingPropertyResponse = z
  .object({ propertyId: z.string().uuid(), detailId: z.string().uuid() })
  .passthrough();
const CreateCondoPropertyRequest = z
  .object({
    propertyName: z.string().nullable().default(null),
    condoName: z.string().nullable().default(null),
    buildingNumber: z.string().nullable().default(null),
    modelName: z.string().nullable().default(null),
    condoRegistrationNumber: z.string().nullable().default(null),
    roomNumber: z.string().nullable().default(null),
    floorNumber: z.string().nullable().default(null),
    usableArea: z.number().nullable().default(null),
    isUnderConstruction: z.boolean().nullable().default(null),
    titleNumber: z.string().nullable().default(null),
    titleType: z.string().nullable().default(null),
    latitude: z.number().nullable().default(null),
    longitude: z.number().nullable().default(null),
    subDistrict: z.string().nullable().default(null),
    district: z.string().nullable().default(null),
    province: z.string().nullable().default(null),
    landOffice: z.string().nullable().default(null),
    dopaSubDistrict: z.string().nullable().default(null),
    dopaDistrict: z.string().nullable().default(null),
    dopaProvince: z.string().nullable().default(null),
    ownerName: z.string().nullable().default(null),
    isOwnerVerified: z.boolean().nullable().default(null),
    buildingConditionType: z.string().nullable().default(null),
    buildingConditionTypeOther: z.string().nullable().default(null),
    obligationType: z.array(z.string()).nullable().default(null),
    obligationDetails: z.string().nullable().default(null),
    mortgageDetails: z.string().nullable().default(null),
    documentValidationResultType: z.string().nullable().default(null),
    locationType: z.string().nullable().default(null),
    locationRemark: z.string().nullable().default(null),
    street: z.string().nullable().default(null),
    soi: z.string().nullable().default(null),
    distanceFromMainRoad: z.number().nullable().default(null),
    carriagewayWidth: z.number().nullable().default(null),
    rightOfWayWidth: z.number().nullable().default(null),
    numberOfLanes: z.number().int().nullable().default(null),
    roadSurfaceType: z.string().nullable().default(null),
    roadSurfaceTypeOther: z.string().nullable().default(null),
    publicUtilityType: z.array(z.string()).nullable().default(null),
    publicUtilityTypeOther: z.string().nullable().default(null),
    landEntranceExitType: z.array(z.string()).nullable().default(null),
    landEntranceExitTypeOther: z.string().nullable().default(null),
    landFillType: z.string().nullable().default(null),
    landFillTypeOther: z.string().nullable().default(null),
    urbanPlanningType: z.string().nullable().default(null),
    urbanPlanningColor: z.string().nullable().default(null),
    urbanPlanningColorOther: z.string().nullable().default(null),
    landUseType: z.array(z.string()).nullable().default(null),
    landUseTypeOther: z.string().nullable().default(null),
    decorationType: z.string().nullable().default(null),
    decorationTypeOther: z.string().nullable().default(null),
    buildingAge: z.number().int().nullable().default(null),
    constructionYear: z.number().int().nullable().default(null),
    numberOfFloors: z.number().nullable().default(null),
    buildingFormType: z.string().nullable().default(null),
    constructionMaterialType: z.string().nullable().default(null),
    roomLayoutType: z.string().nullable().default(null),
    roomLayoutTypeOther: z.string().nullable().default(null),
    locationViewType: z.array(z.string()).nullable().default(null),
    locationViewTypeOther: z.string().nullable().default(null),
    groundFloorMaterialType: z.string().nullable().default(null),
    groundFloorMaterialTypeOther: z.string().nullable().default(null),
    upperFloorMaterialType: z.string().nullable().default(null),
    upperFloorMaterialTypeOther: z.string().nullable().default(null),
    bathroomFloorMaterialType: z.string().nullable().default(null),
    bathroomFloorMaterialTypeOther: z.string().nullable().default(null),
    roofType: z.array(z.string()).nullable().default(null),
    roofTypeOther: z.string().nullable().default(null),
    areaDetails: z.array(CondoAppraisalAreaDetailDto).nullable().default(null),
    totalBuildingArea: z.number().nullable().default(null),
    isExpropriated: z.boolean().nullable().default(null),
    expropriationRemark: z.string().nullable().default(null),
    isInExpropriationLine: z.boolean().nullable().default(null),
    expropriationLineRemark: z.string().nullable().default(null),
    royalDecree: z.string().nullable().default(null),
    otherLegalLimitations: z.string().nullable().default(null),
    isForestBoundary: z.boolean().nullable().default(null),
    forestBoundaryRemark: z.string().nullable().default(null),
    hasFloodProblem: z.boolean().nullable().default(null),
    floodProblemRemark: z.string().nullable().default(null),
    hasPollutionProblem: z.boolean().nullable().default(null),
    pollutionType: z.array(z.string()).nullable().default(null),
    pollutionTypeOther: z.string().nullable().default(null),
    pollutionProblemRemark: z.string().nullable().default(null),
    hasOtherEnvironmentProblem: z.boolean().nullable().default(null),
    otherEnvironmentProblemRemark: z.string().nullable().default(null),
    roadPassInFrontOfLand: z.string().nullable().default(null),
    transportationAccessType: z.array(z.string()).nullable().default(null),
    transportationAccessTypeOther: z.string().nullable().default(null),
    facilityType: z.array(z.string()).nullable().default(null),
    facilityTypeOther: z.string().nullable().default(null),
    environmentType: z.array(z.string()).nullable().default(null),
    environmentTypeOther: z.string().nullable().default(null),
    isMissingFromSurvey: z.boolean().nullable().default(null),
    governmentPricePerSqm: z.number().nullable().default(null),
    governmentPrice: z.number().nullable().default(null),
    fireInsuranceCode: z.string().nullable().default(null),
    buildingInsurancePriceOverride: z.number().nullable().default(null),
    remark: z.string().nullable().default(null),
    constructionInspection: ConstructionInspectionData,
    isRentedOut: z.boolean().nullable().default(null),
    leaseAgreement: LeaseAgreementData,
    rentalInfo: RentalInfoData,
  })
  .partial()
  .passthrough();
const CreateCondoPropertyResponse = z
  .object({ propertyId: z.string().uuid(), detailId: z.string().uuid() })
  .passthrough();
const CreateBuildingPropertyRequest = z
  .object({
    propertyName: z.string().nullable().default(null),
    buildingNumber: z.string().nullable().default(null),
    modelName: z.string().nullable().default(null),
    builtOnTitleNumber: z.string().nullable().default(null),
    ownerNameBuilding: z.string().nullable().default(null),
    isOwnerVerifiedBuilding: z.boolean().nullable().default(null),
    houseNumber: z.string().nullable().default(null),
    houseNumberStatus: z.string().nullable().default(null),
    buildingConditionType: z.string().nullable().default(null),
    buildingConditionTypeOther: z.string().nullable().default(null),
    isUnderConstruction: z.boolean().nullable().default(null),
    constructionLicenseExpirationDate: z
      .string()
      .datetime({ offset: true })
      .nullable()
      .default(null),
    constructionLicenseNumber: z.string().nullable().default(null),
    isAppraisable: z.boolean().nullable().default(null),
    notAppraisableReason: z.string().nullable().default(null),
    obligationType: z.array(z.string()).nullable().default(null),
    obligationDetails: z.string().nullable().default(null),
    mortgageDetails: z.string().nullable().default(null),
    buildingType: z.string().nullable().default(null),
    buildingTypeOther: z.string().nullable().default(null),
    numberOfFloors: z.number().nullable().default(null),
    decorationType: z.string().nullable().default(null),
    decorationTypeOther: z.string().nullable().default(null),
    isEncroachingOthers: z.boolean().nullable().default(null),
    encroachingOthersRemark: z.string().nullable().default(null),
    encroachingOthersArea: z.number().nullable().default(null),
    buildingMaterialType: z.string().nullable().default(null),
    buildingStyleType: z.string().nullable().default(null),
    buildingStyleTypeOther: z.string().nullable().default(null),
    isResidential: z.boolean().nullable().default(null),
    buildingAge: z.number().int().nullable().default(null),
    constructionYear: z.number().int().nullable().default(null),
    residentialRemark: z.string().nullable().default(null),
    constructionStyleType: z.string().nullable().default(null),
    constructionStyleRemark: z.string().nullable().default(null),
    structureType: z.array(z.string()).nullable().default(null),
    structureTypeOther: z.string().nullable().default(null),
    roofFrameType: z.array(z.string()).nullable().default(null),
    roofFrameTypeOther: z.string().nullable().default(null),
    roofType: z.array(z.string()).nullable().default(null),
    roofTypeOther: z.string().nullable().default(null),
    ceilingType: z.array(z.string()).nullable().default(null),
    ceilingTypeOther: z.string().nullable().default(null),
    interiorWallType: z.array(z.string()).nullable().default(null),
    interiorWallTypeOther: z.string().nullable().default(null),
    exteriorWallType: z.array(z.string()).nullable().default(null),
    exteriorWallTypeOther: z.string().nullable().default(null),
    fenceType: z.array(z.string()).nullable().default(null),
    fenceTypeOther: z.string().nullable().default(null),
    constructionType: z.string().nullable().default(null),
    constructionTypeOther: z.string().nullable().default(null),
    buildingWidth: z.number().nullable().default(null),
    buildingLength: z.number().nullable().default(null),
    spaceDivision: z.string().nullable().default(null),
    maintenanceType: z.string().nullable().default(null),
    maintenanceTypeOther: z.string().nullable().default(null),
    doorType: z.array(z.string()).nullable().default(null),
    doorTypeOther: z.string().nullable().default(null),
    windowType: z.array(z.string()).nullable().default(null),
    windowTypeOther: z.string().nullable().default(null),
    sanitaryType: z.array(z.string()).nullable().default(null),
    sanitaryTypeOther: z.string().nullable().default(null),
    buildingSystemType: z.array(z.string()).nullable().default(null),
    buildingSystemTypeOther: z.string().nullable().default(null),
    utilizationType: z.string().nullable().default(null),
    utilizationTypeOther: z.string().nullable().default(null),
    totalBuildingArea: z.number().nullable().default(null),
    buildingCostValue: z.number().nullable().default(null),
    buildingInsurancePrice: z.number().nullable().default(null),
    remark: z.string().nullable().default(null),
    depreciationDetails: z.array(DepreciationItemData).nullable().default(null),
    surfaces: z.array(SurfaceItemData).nullable().default(null),
    constructionInspection: ConstructionInspectionData.nullable().default(null),
  })
  .partial()
  .passthrough();
const CreateBuildingPropertyResponse = z
  .object({ propertyId: z.string().uuid(), detailId: z.string().uuid() })
  .passthrough();
const CopyPropertyToGroupRequest = z.object({ targetGroupId: z.string().uuid() }).passthrough();
const CopyPropertyToGroupResponse = z.object({ propertyId: z.string().uuid() }).passthrough();
const AssignPhotoToTopicRequest = z
  .object({ photoTopicIds: z.array(z.string().uuid()) })
  .passthrough();
const AssignPhotoToTopicResult = z
  .object({ photoId: z.string().uuid(), photoTopicIds: z.array(z.string().uuid()) })
  .passthrough();
const AddPropertyToGroupRequest = z.object({ propertyId: z.string().uuid() }).passthrough();
const AddPropertyToGroupResponse = z.object({ success: z.boolean() }).passthrough();
const AddAppendixDocumentRequest = z
  .object({ galleryPhotoId: z.string().uuid(), displaySequence: z.number().int() })
  .passthrough();
const AddAppendixDocumentResponse = z
  .object({ documentId: z.string().uuid(), appendixId: z.string().uuid() })
  .passthrough();
const RescheduleAppointmentRequest = z
  .object({
    changedBy: z.string(),
    newDateTime: z.string().datetime({ offset: true }),
    reason: z.string().nullish().default(null),
  })
  .passthrough();
const AppointmentDto2 = z
  .object({
    id: z.string().uuid(),
    assignmentId: z.string().uuid(),
    appraisalId: z.string().uuid(),
    appointmentDateTime: z.string().datetime({ offset: true }),
    proposedDate: z.string().datetime({ offset: true }).nullable(),
    locationDetail: z.string().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    status: z.string(),
    reason: z.string().nullable(),
    approvedBy: z.string().nullable(),
    approvedAt: z.string().datetime({ offset: true }).nullable(),
    rescheduleCount: z.number().int(),
    appointedBy: z.string(),
    contactPerson: z.string().nullable(),
    contactPhone: z.string().nullable(),
    createdOn: z.string().datetime({ offset: true }).nullable(),
  })
  .partial()
  .passthrough();
const GetAppointmentResponse = z.object({ appointment: AppointmentDto2 }).passthrough();
const CreateAppointmentRequest = z
  .object({
    appointmentDateTime: z.string().datetime({ offset: true }),
    appointedBy: z.string(),
    locationDetail: z.string().nullish().default(null),
    contactPerson: z.string().nullish().default(null),
    contactPhone: z.string().nullish().default(null),
  })
  .passthrough();
const CreateAppointmentResponse = z.object({ appointmentId: z.string().uuid() }).passthrough();
const CancelAppointmentRequest = z
  .object({ changedBy: z.string(), reason: z.string().nullish().default(null) })
  .passthrough();
const ApproveAppointmentRequest = z.object({ approvedBy: z.string() }).passthrough();
const CreateUploadSessionRequest = z
  .object({ clientReference: z.string(), externalCaseKey: z.string() })
  .passthrough();
const UploadLimitation = z
  .object({
    maxFiles: z.number().int(),
    maxFileBytes: z.number().int(),
    maxTotalBytes: z.number().int(),
  })
  .passthrough();
const CreateUploadSessionResponse2 = z
  .object({
    uploadSessionId: z.string().uuid(),
    status: z.string(),
    expiresAt: z.string(),
    limits: UploadLimitation,
  })
  .passthrough();
const QuotationDto2 = z
  .object({
    id: z.string().uuid(),
    companyId: z.string().uuid(),
    companyName: z.string(),
    totalAmount: z.number(),
    status: z.string(),
    submittedAt: z.string().datetime({ offset: true }),
    isWinner: z.boolean(),
  })
  .passthrough();
const GetQuotationsResponse2 = z.object({ quotations: z.array(QuotationDto2) }).passthrough();
const ApproveQuotationRequest = z.object({ approvalReason: z.string().nullable() }).passthrough();
const UploadDocumentResponse2 = z
  .object({
    documentId: z.string().uuid(),
    fileName: z.string(),
    contentType: z.string(),
    sizeInBytes: z.number().int(),
  })
  .passthrough();
const GetDocumentResponse = z
  .object({
    id: z.string().uuid(),
    fileName: z.string(),
    contentType: z.string(),
    fileSizeBytes: z.number().int(),
    documentType: z.string().nullable(),
    category: z.string().nullable(),
    downloadUrl: z.string(),
    createdOn: z.string().datetime({ offset: true }),
  })
  .passthrough();
const ResubmitRequestResult = z
  .object({
    status: z.string(),
    message: z.string(),
    errorCode: z.string().nullish().default(null),
  })
  .passthrough();
const RequestDetailDto2 = z
  .object({
    hasAppraisalBook: z.boolean(),
    loanDetail: LoanDetailDto.nullable(),
    prevAppraisalId: z.string().uuid().nullable(),
    address: AddressDto2.nullable(),
    contact: ContactDto.nullable(),
    appointment: AppointmentDto.nullable(),
    fee: FeeDto.nullable(),
  })
  .passthrough();
const CreateRequestRequest2 = z
  .object({
    uploadSessionId: z.string().nullable(),
    purpose: z.string(),
    channel: z.string(),
    requestor: UserInfoDto,
    creator: UserInfoDto,
    priority: z.string(),
    isPma: z.boolean(),
    detail: RequestDetailDto2,
    customers: z.array(RequestCustomerDto),
    properties: z.array(RequestPropertyDto),
    titles: z.array(RequestTitleDto),
    documents: z.array(RequestDocumentDto),
    comments: z.array(RequestCommentDto),
  })
  .passthrough();
const CreateRequestResponse2 = z.object({ requestId: z.string().uuid() }).passthrough();
const SimulateTaskCompletionRequest = z
  .object({
    correlationId: z.string().uuid().nullable().default(null),
    taskName: z.string().nullable().default(null),
    actionTaken: z.string().nullable().default(null),
  })
  .partial()
  .passthrough();
const SimulateTaskAssignmentRequest = z
  .object({
    correlationId: z.string().uuid().nullable().default(null),
    taskName: z.string().nullable().default(null),
    assignedTo: z.string().nullable().default(null),
    assignedType: z.string().nullable().default(null),
  })
  .partial()
  .passthrough();
const SimulateTransitionCompletedRequest = z
  .object({
    correlationId: z.string().uuid().nullable().default(null),
    requestId: z.number().int().nullable().default(null),
    taskName: z.string().nullable().default(null),
    currentState: z.string().nullable().default(null),
    assignedTo: z.string().nullable().default(null),
    assignedType: z.string().nullable().default(null),
  })
  .partial()
  .passthrough();

// =============================================================================
// PMA Property schemas
// =============================================================================
const GetLandPMAPropertyResponse = z.object({
  propertyId: z.string().uuid(),
  appraisalId: z.string().uuid(),
  sellingPrice: z.number().nullable(),
  forcedSalePrice: z.number().nullable(),
  buildingInsurancePrice: z.number().nullable(),
  externalSyncStatus: z.string(),
  externalSyncError: z.string().nullable(),
  externalSyncedAt: z.string().nullable(),
  subDistrict: z.string().nullable(),
  district: z.string().nullable(),
  province: z.string().nullable(),
  titles: z.array(LandTitleItemData).nullable(),
});

const GetCondoPMAPropertyResponse = z.object({
  propertyId: z.string().uuid(),
  appraisalId: z.string().uuid(),
  buildingInsurancePrice: z.number().nullable(),
  sellingPrice: z.number().nullable(),
  forcedSalePrice: z.number().nullable(),
  externalSyncStatus: z.string(),
  externalSyncError: z.string().nullable(),
  externalSyncedAt: z.string().nullable(),
  condoName: z.string().nullable(),
  buildingNumber: z.string().nullable(),
  titleNumber: z.string().nullable(),
  condoRegistrationNumber: z.string().nullable(),
  roomNumber: z.string().nullable(),
  floorNumber: z.string().nullable(),
  subDistrict: z.string().nullable(),
  district: z.string().nullable(),
  province: z.string().nullable(),
});

const CreateLandPMAPropertyRequest = z.object({
  sellingPrice: z.number().nullable().optional(),
  forcedSalePrice: z.number().nullable().optional(),
  buildingInsurancePrice: z.number().nullable().optional(),
  titles: z.array(LandTitleItemData).nullable().optional(),
  subDistrict: z.string().nullable().optional(),
  district: z.string().nullable().optional(),
  province: z.string().nullable().optional(),
});

const CreateLandPMAPropertyResponse = z.object({
  propertyId: z.string().uuid(),
  landDetailId: z.string().uuid(),
});

const CreateCondoPMAPropertyRequest = z.object({
  sellingPrice: z.number().nullable().optional(),
  forcedSalePrice: z.number().nullable().optional(),
  buildingInsurancePrice: z.number().nullable().optional(),
  condoName: z.string().nullable().optional(),
  titleNumber: z.string().nullable().optional(),
  condoRegistrationNumber: z.string().nullable().optional(),
  roomNumber: z.string().nullable().optional(),
  floorNumber: z.string().nullable().optional(),
  buildingNumber: z.string().nullable().optional(),
  subDistrict: z.string().nullable().optional(),
  district: z.string().nullable().optional(),
  province: z.string().nullable().optional(),
});

const CreateCondoPMAPropertyResponse = z.object({
  propertyId: z.string().uuid(),
  detailId: z.string().uuid(),
});

const UpdateLandPMAPropertyRequest = z.object({
  sellingPrice: z.number().nullable().optional(),
  forcedSalePrice: z.number().nullable().optional(),
  buildingInsurancePrice: z.number().nullable().optional(),
  titles: z.array(LandTitleItemData).nullable().optional(),
  subDistrict: z.string().nullable().optional(),
  district: z.string().nullable().optional(),
  province: z.string().nullable().optional(),
});

const UpdateCondoPMAPropertyRequest = z.object({
  sellingPrice: z.number().nullable().optional(),
  forcedSalePrice: z.number().nullable().optional(),
  buildingInsurancePrice: z.number().nullable().optional(),
  condoName: z.string().nullable().optional(),
  titleNumber: z.string().nullable().optional(),
  condoRegistrationNumber: z.string().nullable().optional(),
  roomNumber: z.string().nullable().optional(),
  floorNumber: z.string().nullable().optional(),
  buildingNumber: z.string().nullable().optional(),
  subDistrict: z.string().nullable().optional(),
  district: z.string().nullable().optional(),
  province: z.string().nullable().optional(),
});

// ─── Appraisal Data Correction ────────────────────────────────────────────
// Hand-added: no codegen script in this repo for the correction endpoints.
// Every field is optional — null/absent means "leave unchanged" on the wire;
// the FE only ever sends dirty fields. See appraisalDataCorrection feature.
const LandTitleCorrectionRequest = z
  .object({
    titleId: z.string().uuid(),
    titleNumber: z.string().nullable(),
    titleType: z.string().nullable(),
    bookNumber: z.string().nullable(),
    pageNumber: z.string().nullable(),
    landParcelNumber: z.string().nullable(),
    surveyNumber: z.string().nullable(),
    mapSheetNumber: z.string().nullable(),
    rawang: z.string().nullable(),
    aerialMapName: z.string().nullable(),
    aerialMapNumber: z.string().nullable(),
    boundaryMarkerType: z.string().nullable(),
    boundaryMarkerRemark: z.string().nullable(),
    documentValidationResultType: z.string().nullable(),
    isMissingFromSurvey: z.boolean().nullable(),
    remark: z.string().nullable(),
  })
  .partial()
  .extend({ titleId: z.string().uuid() });
const LandCorrectionRequest = z
  .object({
    propertyName: z.string().nullable(),
    landDescription: z.string().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    subDistrict: z.string().nullable(),
    district: z.string().nullable(),
    province: z.string().nullable(),
    landOffice: z.string().nullable(),
    dopaSubDistrict: z.string().nullable(),
    dopaDistrict: z.string().nullable(),
    dopaProvince: z.string().nullable(),
    ownerName: z.string().nullable(),
    isOwnerVerified: z.boolean().nullable(),
    // Coded value ('02'..'99'), not a boolean — matches the radio-group field config.
    obligationType: z.array(z.string()).nullable(),
    mortgageDetails: z.string().nullable(),
    obligationDetails: z.string().nullable(),
    isLandLocationVerified: z.boolean().nullable(),
    landCheckMethodType: z.array(z.string()).nullable(),
    landCheckMethodTypeOther: z.string().nullable(),
    street: z.string().nullable(),
    soi: z.string().nullable(),
    village: z.string().nullable(),
    addressLocation: z.string().nullable(),
    remark: z.string().nullable(),
  })
  .partial();
const BuildingCorrectionRequest = z
  .object({
    propertyName: z.string().nullable(),
    buildingNumber: z.string().nullable(),
    modelName: z.string().nullable(),
    builtOnTitleNumber: z.string().nullable(),
    houseNumber: z.string().nullable(),
    // Coded value, not a boolean.
    houseNumberStatus: z.string().nullable(),
    ownerName: z.string().nullable(),
    isOwnerVerified: z.boolean().nullable(),
    obligationType: z.array(z.string()).nullable(),
    mortgageDetails: z.string().nullable(),
    obligationDetails: z.string().nullable(),
    remark: z.string().nullable(),
  })
  .partial();
const CondoCorrectionRequest = z
  .object({
    propertyName: z.string().nullable(),
    condoName: z.string().nullable(),
    buildingNumber: z.string().nullable(),
    modelName: z.string().nullable(),
    builtOnTitleNumber: z.string().nullable(),
    condoRegistrationNumber: z.string().nullable(),
    roomNumber: z.string().nullable(),
    // String, unlike GetCondoPropertyResponse.floorNumber (number) — DTO trap.
    floorNumber: z.string().nullable(),
    physicalFloorNumber: z.number().nullable(),
    titleNumber: z.string().nullable(),
    titleType: z.string().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    subDistrict: z.string().nullable(),
    district: z.string().nullable(),
    province: z.string().nullable(),
    landOffice: z.string().nullable(),
    dopaSubDistrict: z.string().nullable(),
    dopaDistrict: z.string().nullable(),
    dopaProvince: z.string().nullable(),
    ownerName: z.string().nullable(),
    isOwnerVerified: z.boolean().nullable(),
    obligationType: z.array(z.string()).nullable(),
    mortgageDetails: z.string().nullable(),
    obligationDetails: z.string().nullable(),
    documentValidationResultType: z.string().nullable(),
    street: z.string().nullable(),
    soi: z.string().nullable(),
    remark: z.string().nullable(),
  })
  .partial();
const VehicleCorrectionRequest = z
  .object({
    propertyName: z.string().nullable(),
    vehicleName: z.string().nullable(),
    engineNo: z.string().nullable(),
    chassisNo: z.string().nullable(),
    registrationNumber: z.string().nullable(),
    brand: z.string().nullable(),
    model: z.string().nullable(),
    countryOfManufacture: z.string().nullable(),
    ownerName: z.string().nullable(),
    isOwnerVerified: z.boolean().nullable(),
    location: z.string().nullable(),
    other: z.string().nullable(),
    remark: z.string().nullable(),
  })
  .partial();
const VesselCorrectionRequest = z
  .object({
    propertyName: z.string().nullable(),
    vesselName: z.string().nullable(),
    vesselCurrentName: z.string().nullable(),
    formerName: z.string().nullable(),
    engineNo: z.string().nullable(),
    registrationNumber: z.string().nullable(),
    registrationDate: z.string().datetime({ offset: true }).nullable(),
    vesselType: z.string().nullable(),
    classOfVessel: z.string().nullable(),
    brand: z.string().nullable(),
    model: z.string().nullable(),
    placeOfManufacture: z.string().nullable(),
    ownerName: z.string().nullable(),
    isOwnerVerified: z.boolean().nullable(),
    location: z.string().nullable(),
    other: z.string().nullable(),
    remark: z.string().nullable(),
  })
  .partial();
const MachineryCorrectionRequest = z
  .object({
    propertyName: z.string().nullable(),
    machineName: z.string().nullable(),
    engineNo: z.string().nullable(),
    chassisNo: z.string().nullable(),
    registrationNumber: z.string().nullable(),
    serialNo: z.string().nullable(),
    brand: z.string().nullable(),
    model: z.string().nullable(),
    series: z.string().nullable(),
    manufacturer: z.string().nullable(),
    ownerName: z.string().nullable(),
    isOwnerVerified: z.boolean().nullable(),
    location: z.string().nullable(),
    other: z.string().nullable(),
    remark: z.string().nullable(),
  })
  .partial();
const LeaseAgreementCorrectionRequest = z
  .object({
    lesseeName: z.string().nullable(),
    lessorName: z.string().nullable(),
    contractNo: z.string().nullable(),
    remark: z.string().nullable(),
  })
  .partial();
const CorrectPropertyDataRequest = z
  .object({
    reason: z.string().min(1).max(1000),
    description: z.string().nullable(),
    land: LandCorrectionRequest.nullable(),
    landTitles: z.array(LandTitleCorrectionRequest).nullable(),
    building: BuildingCorrectionRequest.nullable(),
    condo: CondoCorrectionRequest.nullable(),
    vehicle: VehicleCorrectionRequest.nullable(),
    vessel: VesselCorrectionRequest.nullable(),
    machinery: MachineryCorrectionRequest.nullable(),
    leaseAgreement: LeaseAgreementCorrectionRequest.nullable(),
  })
  .partial()
  .extend({ reason: z.string().min(1).max(1000) });
const CorrectPropertyDataResponse = z
  .object({
    appraisalId: z.string().uuid(),
    propertyId: z.string().uuid(),
    changedFieldCount: z.number().int(),
    // JSON-encoded diff string — parsed on demand by the caller, not eagerly here.
    changedFields: z.string(),
  })
  .passthrough();
const PropertyCorrectionChangeDto = z
  .object({
    field: z.string(),
    from: z.string().nullable(),
    to: z.string().nullable(),
  })
  .passthrough();
const PropertyCorrectionDto = z
  .object({
    id: z.string().uuid(),
    // null = a document / summary-regeneration entry rather than a property correction
    appraisalPropertyId: z.string().uuid().nullable(),
    propertyType: z.string(),
    reason: z.string(),
    changedBy: z.string(),
    changedAt: z.string().datetime({ offset: true }),
    changes: z.array(PropertyCorrectionChangeDto),
  })
  .passthrough();
const GetPropertyCorrectionsResponse = z
  .object({ corrections: z.array(PropertyCorrectionDto) })
  .passthrough();

export const schemas = {
  SearchResultItem,
  GlobalSearchResults,
  GlobalSearchResult,
  AddressDto,
  RequestTitleDocumentDto,
  RequestTitleDto,
  GetRequestTitlesByRequestIdResponse,
  GetRequestTitleByIdResponse,
  UserInfoDto,
  LoanDetailDto,
  AddressDto2,
  ContactDto,
  AppointmentDto,
  FeeDto,
  RequestDetailDto,
  RequestCustomerDto,
  RequestPropertyDto,
  RequestDocumentDto,
  UpdateRequestRequest,
  UpdateRequestResponse,
  GetRequestByIdResponse,
  DeleteRequestResponse,
  UpdateDraftRequestRequest,
  UpdateDraftRequestResponse,
  SubmitRequestResponse,
  GetRequestListItem,
  PaginatedResultOfGetRequestListItem,
  GetRequestsResponse,
  RequestCommentDto,
  CreateRequestRequest,
  CreateRequestResponse,
  CreateDraftRequestRequest,
  CreateDraftRequestResponse,
  DocumentItemDto,
  DocumentSectionDto,
  GetRequestDocumentsByRequestIdResponse,
  UpdateRequestCommentRequest,
  UpdateRequestCommentResponse,
  RemoveRequestCommentResponse,
  GetRequestCommentByIdResponse,
  GetRequestCommentsByRequestIdResponse,
  AddRequestCommentRequest,
  AddRequestCommentResponse,
  ApplicationDocumentChecklistItem,
  TitleDocumentChecklistItem,
  TitleDocumentChecklistGroup,
  GetRequestDocumentChecklistResponse,
  PermissionDto,
  RoleDto,
  PaginatedResultOfRoleDto,
  GetRoleResult,
  CreateRoleRequest,
  CreateRoleResponse,
  GetRoleByIdResponse,
  DeleteRoleResponse,
  PaginatedResultOfPermissionDto,
  GetPermissionResult,
  CreatePermissionRequest,
  CreatePermissionResponse,
  GetPermissionByIdResponse,
  DeletePermissionResponse,
  UpdateProfileRequest,
  UpdateProfileResponse,
  TokenRequest,
  RegisterUserPermissionDto,
  RegisterUserRequest,
  RegisterUserResponse,
  RegisterClientRequest,
  RegisterClientResponse,
  MeResponse,
  UpdateCompanyRequest,
  UpdateCompanyResponse,
  CompanyDto,
  GetCompanyByIdResponse,
  DeleteCompanyResponse,
  GetCompaniesResponse,
  CreateCompanyRequest,
  CreateCompanyResponse,
  MarkNotificationAsReadResponse,
  WorkflowStepDto,
  GetWorkflowStatusResponse,
  NotificationType,
  NotificationDto,
  GetUserNotificationsResponse,
  ParameterDto,
  UpdateDocumentTypeRequest,
  UpdateDocumentRequirementRequest,
  DocumentTypeDto,
  GetDocumentTypesResponse,
  CreateDocumentTypeRequest,
  CreateDocumentTypeResponse,
  DocumentRequirementDto,
  GetDocumentRequirementsResponse,
  CreateDocumentRequirementRequest,
  CreateDocumentRequirementResponse,
  DocumentChecklistItemDto,
  PropertyTypeDocumentGroupDto,
  GetDocumentChecklistResponse,
  ConstructionWorkItemDto,
  ConstructionWorkGroupDto,
  AddressDto3,
  DocumentLink,
  Input,
  CreateUploadSessionResponse,
  UploadDocumentResponse,
  TaskDto,
  PaginatedResultOfTaskDto,
  GetTasksResponse,
  GetMyTasksResponse,
  AssignmentOverrideRequest,
  StartWorkflowRequest,
  ActivityPosition,
  ActivityDefinition,
  TransitionType,
  TransitionDefinition,
  WorkflowMetadata,
  WorkflowSchema,
  CreateWorkflowDefinitionRequest,
  CompleteActivityRequest,
  UpdateCollateralEngagementRequest,
  UpdateCollateralEngagementResponse,
  CollateralPropertyDto,
  CollateralDetailDto,
  CollateralSizeDto,
  CollateralMachineDto,
  CollateralVehicleDto,
  CollateralVesselDto,
  CoordinateDto,
  CollateralLocationDto,
  CollateralLandDto,
  CollateralBuildingDto,
  CollateralCondoDto,
  LandTitleDocumentDetailDto,
  LandTitleAreaDto,
  LandTitleDto,
  UpdateCollateralRequest,
  UpdateCollateralResponse,
  CollateralEngagementDto,
  GetCollateralByIdResponse,
  DeleteCollateralResponse,
  CollateralMasterDto,
  PaginatedResultOfCollateralMasterDto,
  GetCollateralResponse,
  CreateCollateralRequest,
  CreateCollateralResponse,
  QuotationDto,
  PaginatedResultOfQuotationDto,
  GetQuotationsResponse,
  CreateQuotationRequest,
  CreateQuotationResponse,
  GetQuotationByIdResponse,
  UpdatePricingAnalysisRequest,
  UpdatePricingAnalysisResponse,
  MethodDto,
  ApproachDto,
  PricingAnalysisDocumentDto,
  GetPricingAnalysisResponse,
  SetManualCostBreakdownRequest,
  SetManualCostBreakdownResponse,
  UpdateMethodRequest,
  UpdateMethodResponse,
  UpdateFinalValueRequest,
  UpdateFinalValueResponse,
  UpdateFactorScoreRequest,
  UpdateFactorScoreResponse,
  DeleteFactorScoreResponse,
  UpdateComparableLinkRequest,
  UpdateComparableLinkResponse,
  UpdateCalculationRequest,
  UpdateCalculationResponse,
  UpdateApproachRequest,
  UpdateApproachResponse,
  StartPricingAnalysisResponse,
  SetFinalValueRequest,
  SetFinalValueResponse,
  UpdateRemarkRequest,
  UpdateRemarkResponse,
  SelectMethodResponse,
  ComparativeFactorInput,
  FactorScoreInput,
  CalculationInput,
  SaveComparativeAnalysisRequest,
  SaveComparativeAnalysisResponse,
  ResetPricingMethodResult,
  RemoveMethodResult,
  RecalculateFactorsResponse,
  LinkComparableRequest,
  LinkComparableResponse,
  GetPricingAnalysisByGroupResponse,
  CreatePricingAnalysisResponse,
  LinkedComparableDto,
  ComparativeFactorDto,
  FactorScoreDto,
  CalculationDto,
  RsqResultDto,
  GetComparativeFactorsResponse,
  CompletePricingAnalysisRequest,
  CompletePricingAnalysisResponse,
  AddMethodRequest,
  AddMethodResponse,
  AddFactorScoreRequest,
  AddFactorScoreResponse,
  AddCalculationRequest,
  AddCalculationResponse,
  AddApproachRequest,
  AddApproachResponse,
  UpdateMarketComparableTemplateRequest,
  UpdateMarketComparableTemplateResponse,
  FactorTranslationDto,
  TemplateFactorDto,
  MarketComparableTemplateDetailDto,
  GetMarketComparableTemplateByIdResponse,
  MarketComparableTemplateDto,
  GetMarketComparableTemplatesResponse,
  CreateMarketComparableTemplateRequest,
  CreateMarketComparableTemplateResponse,
  AddFactorToTemplateRequest,
  AddFactorToTemplateResponse,
  UpdateMarketComparableRequest,
  UpdateMarketComparableResponse,
  FactorDataType,
  FactorDataDto,
  ImageDto,
  MarketComparableDetailDto,
  GetMarketComparableByIdResponse,
  FactorDataItem,
  SetMarketComparableFactorDataRequest,
  SetMarketComparableFactorDataResponse,
  MarketComparableDto,
  PaginatedResultOfMarketComparableDto,
  GetMarketComparablesResponse,
  CreateMarketComparableRequest,
  CreateMarketComparableResponse,
  DeleteMarketComparableResponse,
  AddMarketComparableImageRequest,
  AddMarketComparableImageResponse,
  FactorTranslationRequest,
  UpdateMarketComparableFactorRequest,
  UpdateMarketComparableFactorResponse,
  MarketComparableFactorDto,
  GetMarketComparableFactorsResponse,
  CreateMarketComparableFactorRequest,
  CreateMarketComparableFactorResponse,
  UpdatePaymentRequest,
  UpdateFeeItemRequest,
  UpdateFeeRequest,
  RejectFeeItemRequest,
  RecordPaymentRequest,
  AppraisalFeeItemDto,
  PaymentHistoryDto,
  AppraisalFeeDto,
  GetAppraisalFeesResponse,
  ApproveFeeItemRequest,
  AddFeeItemRequest,
  AddFeeItemResult,
  SaveDecisionSummaryRequest,
  SaveDecisionSummaryResponse,
  ApproachItem,
  ApproachMatrixGroup,
  GovernmentPriceRow,
  DecisionApprovalListItem,
  GetDecisionSummaryResponse,
  UpdateComparativeAnalysisTemplateRequest,
  UpdateComparativeAnalysisTemplateResponse,
  TemplateFactorDto2,
  GetComparativeAnalysisTemplateByIdResponse,
  TemplateDto,
  GetComparativeAnalysisTemplatesResponse,
  CreateComparativeAnalysisTemplateRequest,
  CreateComparativeAnalysisTemplateResponse,
  AddFactorToTemplateRequest2,
  AddFactorToTemplateResponse2,
  SubmitVoteRequest,
  SubmitVoteResponse,
  ApprovalListItem,
  GetApprovalListResponse,
  AssignCommitteeResponse,
  CommitteeDto,
  PaginatedResultOfCommitteeDto,
  GetCommitteesResponse,
  CreateCommitteeRequest,
  CreateCommitteeResponse,
  RejectAssignmentRequest,
  AssignmentDto,
  GetAssignmentsResponse,
  AssignAppraisalRequest,
  AssignAppraisalResponse,
  CancelAssignmentRequest,
  UpdateVesselPropertyRequest,
  GetVesselPropertyResponse,
  UpdateVehiclePropertyRequest,
  GetLandPMAPropertyResponse,
  GetCondoPMAPropertyResponse,
  CreateLandPMAPropertyRequest,
  CreateLandPMAPropertyResponse,
  CreateCondoPMAPropertyRequest,
  CreateCondoPMAPropertyResponse,
  UpdateLandPMAPropertyRequest,
  UpdateCondoPMAPropertyRequest,
  GetVehiclePropertyResponse,
  UpdatePropertyGroupRequest,
  UpdatePropertyGroupResponse,
  PropertyPhotoDto,
  PropertyGroupItemDto,
  GetPropertyGroupByIdResponse,
  DeletePropertyGroupResponse,
  UpdatePhotoTopicRequest,
  UpdatePhotoTopicResult,
  UpdateMachineryPropertyRequest,
  GetMachineryPropertyResponse,
  LandTitleItemData,
  LandAreaDeductionRequest,
  LeaseAgreementData,
  UpFrontEntryData,
  GrowthPeriodEntryData,
  RentalScheduleEntryData,
  RentalScheduleOverrideData,
  RentalInfoData,
  LandAreaDeductionData,
  LeaseAgreementDetailDto,
  UpFrontEntryResponseDto,
  GrowthPeriodEntryResponseDto,
  ScheduleEntryResponseDto,
  ScheduleOverrideResponseDto,
  RentalInfoDto,
  LeaseAgreementDetailDto2,
  RentalInfoDto2,
  UpdateLandPropertyRequest,
  GetLandPropertyResponse,
  DepreciationPeriodItemData,
  DepreciationItemData,
  SurfaceItemData,
  ConstructionWorkDetailData,
  ConstructionInspectionData,
  UpdateLandAndBuildingPropertyRequest,
  BuildingAppraisalDepreciationPeriodDto,
  BuildingAppraisalDepreciationDetailDto,
  BuildingAppraisalSurfaceDto,
  ConstructionWorkDetailDto,
  ConstructionInspectionDto,
  GetLandAndBuildingPropertyResponse,
  UpdateGalleryPhotoRequest,
  UpdateGalleryPhotoResponse,
  CondoAppraisalAreaDetailDto,
  UpdateCondoPropertyRequest,
  GetCondoPropertyResponse,
  UpdateBuildingPropertyRequest,
  GetBuildingPropertyResponse,
  UpdateAppendixLayoutRequest,
  UpdateAppendixLayoutResponse,
  UnsetPropertyThumbnailResult,
  SetPropertyThumbnailResult,
  LawAndRegulationImageInput,
  LawAndRegulationItemInput,
  SaveLawAndRegulationsRequest,
  SaveLawAndRegulationsResponse,
  LawAndRegulationImageDto,
  LawAndRegulationDto,
  GetLawAndRegulationsResult,
  ReorderPropertiesInGroupRequest,
  ReorderPropertiesInGroupResponse,
  RemovePropertyFromGroupResponse,
  RemoveAppendixDocumentResponse,
  MovePropertyToGroupRequest,
  MovePropertyToGroupResponse,
  LinkPhotoToPropertyRequest,
  LinkPhotoToPropertyResponse,
  LinkAppraisalComparableRequest,
  LinkAppraisalComparableResponse,
  ComparableAdjustmentDto,
  AppraisalComparableDto,
  GetAppraisalComparablesResponse,
  PropertyGroupDto,
  GetPropertyGroupsResponse,
  CreatePropertyGroupRequest,
  CreatePropertyGroupResponse,
  TopicPhotoDto,
  PhotoTopicDto,
  GetPhotoTopicsResult,
  CreatePhotoTopicRequest,
  CreatePhotoTopicResult,
  GetMachinerySummaryResponse,
  CreateOrUpdateMachinerySummaryRequest,
  CreateOrUpdateMachinerySummaryResponse,
  GalleryPhotoDto,
  GetGalleryPhotosResult,
  AddGalleryPhotoRequest,
  AddGalleryPhotoResponse,
  AppraisalDto,
  PaginatedResultOfAppraisalDto,
  GetAppraisalsResponse,
  CreateAppraisalRequest,
  CreateAppraisalResponse,
  GetAppraisalByIdResponse,
  AppendixDocumentResponse,
  AppraisalAppendixResponse,
  GetAppraisalAppendicesResponse,
  CreateVesselPropertyRequest,
  CreateVesselPropertyResponse,
  CreateVehiclePropertyRequest,
  CreateVehiclePropertyResponse,
  CreateMachineryPropertyRequest,
  CreateMachineryPropertyResponse,
  LandTitleItemRequest,
  CreateLandPropertyRequest,
  CreateLandPropertyResponse,
  CreateLandAndBuildingPropertyRequest,
  CreateLandAndBuildingPropertyResponse,
  CreateCondoPropertyRequest,
  CreateCondoPropertyResponse,
  CreateBuildingPropertyRequest,
  CreateBuildingPropertyResponse,
  CopyPropertyToGroupRequest,
  CopyPropertyToGroupResponse,
  AssignPhotoToTopicRequest,
  AssignPhotoToTopicResult,
  AddPropertyToGroupRequest,
  AddPropertyToGroupResponse,
  AddAppendixDocumentRequest,
  AddAppendixDocumentResponse,
  RescheduleAppointmentRequest,
  AppointmentDto2,
  GetAppointmentResponse,
  CreateAppointmentRequest,
  CreateAppointmentResponse,
  CancelAppointmentRequest,
  ApproveAppointmentRequest,
  CreateUploadSessionRequest,
  UploadLimitation,
  CreateUploadSessionResponse2,
  QuotationDto2,
  GetQuotationsResponse2,
  ApproveQuotationRequest,
  UploadDocumentResponse2,
  GetDocumentResponse,
  ResubmitRequestResult,
  RequestDetailDto2,
  CreateRequestRequest2,
  CreateRequestResponse2,
  SimulateTaskCompletionRequest,
  SimulateTaskAssignmentRequest,
  SimulateTransitionCompletedRequest,
  LandTitleCorrectionRequest,
  LandCorrectionRequest,
  BuildingCorrectionRequest,
  CondoCorrectionRequest,
  VehicleCorrectionRequest,
  VesselCorrectionRequest,
  MachineryCorrectionRequest,
  LeaseAgreementCorrectionRequest,
  CorrectPropertyDataRequest,
  CorrectPropertyDataResponse,
  PropertyCorrectionChangeDto,
  PropertyCorrectionDto,
  GetPropertyCorrectionsResponse,
};

export type CreateRequestRequestType = z.infer<typeof CreateRequestRequest>;
export type CreateRequestResponseType = z.infer<typeof CreateRequestResponse>;
export type GetAppraisalByIdResponseType = z.infer<typeof GetAppraisalByIdResponse>;
export type UpdateBuildingPropertyRequestType = z.infer<typeof UpdateBuildingPropertyRequest>;
export type CreateLandBuildingRequestType = z.infer<typeof CreateLandAndBuildingPropertyRequest>;
export type CreateLandBuildingResponseType = z.infer<typeof CreateLandAndBuildingPropertyResponse>;
export type UpdateCondoPropertyRequestType = z.infer<typeof UpdateCondoPropertyRequest>;
export type UpdateLandAndBuildingPropertyRequestType = z.infer<
  typeof UpdateLandAndBuildingPropertyRequest
>;
export type UpdateLandPropertyRequestType = z.infer<typeof UpdateLandPropertyRequest>;
export type UpdateMachineryPropertyRequestType = z.infer<typeof UpdateMachineryPropertyRequest>;

// Property Create types
export type CreateLandPropertyRequestType = z.infer<typeof CreateLandPropertyRequest>;
export type CreateLandPropertyResponseType = z.infer<typeof CreateLandPropertyResponse>;
export type CreateBuildingPropertyRequestType = z.infer<typeof CreateBuildingPropertyRequest>;
export type CreateBuildingPropertyResponseType = z.infer<typeof CreateBuildingPropertyResponse>;
export type CreateCondoPropertyRequestType = z.infer<typeof CreateCondoPropertyRequest>;
export type CreateCondoPropertyResponseType = z.infer<typeof CreateCondoPropertyResponse>;
export type CreateMachineryPropertyRequestType = z.infer<typeof CreateMachineryPropertyRequest>;
export type CreateMachineryPropertyResponseType = z.infer<typeof CreateMachineryPropertyResponse>;

// Property Get types
export type GetLandPropertyResponseType = z.infer<typeof GetLandPropertyResponse>;
export type GetBuildingPropertyResponseType = z.infer<typeof GetBuildingPropertyResponse>;
export type GetCondoPropertyResponseType = z.infer<typeof GetCondoPropertyResponse>;
export type GetLandAndBuildingPropertyResponseType = z.infer<
  typeof GetLandAndBuildingPropertyResponse
>;
export type GetMachineryPropertyResponseType = z.infer<typeof GetMachineryPropertyResponse>;
// PMA Property types
export type GetLandPMAPropertyResponseType = z.infer<typeof GetLandPMAPropertyResponse>;
export type GetCondoPMAPropertyResponseType = z.infer<typeof GetCondoPMAPropertyResponse>;
export type CreateLandPMAPropertyRequestType = z.infer<typeof CreateLandPMAPropertyRequest>;
export type CreateLandPMAPropertyResponseType = z.infer<typeof CreateLandPMAPropertyResponse>;
export type CreateCondoPMAPropertyRequestType = z.infer<typeof CreateCondoPMAPropertyRequest>;
export type CreateCondoPMAPropertyResponseType = z.infer<typeof CreateCondoPMAPropertyResponse>;
export type UpdateLandPMAPropertyRequestType = z.infer<typeof UpdateLandPMAPropertyRequest>;
export type UpdateCondoPMAPropertyRequestType = z.infer<typeof UpdateCondoPMAPropertyRequest>;

// Property Update response types
// export type UpdateBuildingPropertyResponseType = z.infer<typeof UpdateBuildingPropertyResponse>;
// export type UpdateCondoPropertyResponseType = z.infer<typeof UpdateCondoPropertyResponse>;
// export type UpdateLandAndBuildingPropertyResponseType = z.infer<
//   typeof UpdateLandAndBuildingPropertyResponse
// >;
// export type UpdateLandPropertyResponseType = z.infer<typeof UpdateLandPropertyResponse>;

// LandTitleItemRequest type
export type LandTitleItemRequestType = z.infer<typeof LandTitleItemRequest>;

// Task types
export type TaskItemType = z.infer<typeof TaskDto>;
export type PaginatedResultOfTaskItemType = z.infer<typeof PaginatedResultOfTaskDto>;
export type GetTasksResponseType = z.infer<typeof GetTasksResponse>;

// Assignment types
export type AssignmentDtoType = z.infer<typeof AssignmentDto>;
export type GetAssignmentsResponseType = z.infer<typeof GetAssignmentsResponse>;
export type AssignAppraisalRequestType = z.infer<typeof AssignAppraisalRequest>;
export type AssignAppraisalResponseType = z.infer<typeof AssignAppraisalResponse>;
export type RejectAssignmentRequestType = z.infer<typeof RejectAssignmentRequest>;
export type CancelAssignmentRequestType = z.infer<typeof CancelAssignmentRequest>;

// Quotation types
export type QuotationDtoType = z.infer<typeof QuotationDto>;
export type PaginatedResultOfQuotationDtoType = z.infer<typeof PaginatedResultOfQuotationDto>;
export type GetQuotationsResponseType = z.infer<typeof GetQuotationsResponse>;
export type CreateQuotationRequestType = z.infer<typeof CreateQuotationRequest>;
export type CreateQuotationResponseType = z.infer<typeof CreateQuotationResponse>;
export type GetQuotationByIdResponseType = z.infer<typeof GetQuotationByIdResponse>;

// Market Comparable types
export type MarketComparableDtoType = z.infer<typeof MarketComparableDto>;
export type PaginatedResultOfMarketComparableDtoType = z.infer<
  typeof PaginatedResultOfMarketComparableDto
>;
export type GetMarketComparablesResponseType = z.infer<typeof GetMarketComparablesResponse>;
export type CreateMarketComparableRequestType = z.infer<typeof CreateMarketComparableRequest>;
export type CreateMarketComparableResponseType = z.infer<typeof CreateMarketComparableResponse>;
export type MarketComparableDetailDtoType = z.infer<typeof MarketComparableDetailDto>;
export type GetMarketComparableByIdResponseType = z.infer<typeof GetMarketComparableByIdResponse>;
export type MarketComparableTemplateDtoType = z.infer<typeof MarketComparableTemplateDto>;
export type GetMarketComparableTemplatesResponseType = z.infer<
  typeof GetMarketComparableTemplatesResponse
>;
export type MarketComparableFactorDtoType = z.infer<typeof MarketComparableFactorDto>;
export type GetMarketComparableFactorsResponseType = z.infer<
  typeof GetMarketComparableFactorsResponse
>;
export type UpdateMarketComparableRequestType = z.infer<typeof UpdateMarketComparableRequest>;
export type UpdateMarketComparableResponseType = z.infer<typeof UpdateMarketComparableResponse>;
export type GetMarketComparableTemplateByIdResponseType = z.infer<
  typeof GetMarketComparableTemplateByIdResponse
>;
export type DeleteMarketComparableResponseType = z.infer<typeof DeleteMarketComparableResponse>;

// Appraisal Comparable types
export type LinkAppraisalComparableRequestType = z.infer<typeof LinkAppraisalComparableRequest>;
export type LinkAppraisalComparableResponseType = z.infer<typeof LinkAppraisalComparableResponse>;
export type ComparableAdjustmentDtoType = z.infer<typeof ComparableAdjustmentDto>;
export type AppraisalComparableDtoType = z.infer<typeof AppraisalComparableDto>;
export type GetAppraisalComparablesResponseType = z.infer<typeof GetAppraisalComparablesResponse>;

// Appointment types
export type AppointmentDto2Type = z.infer<typeof AppointmentDto2>;
export type GetAppointmentResponseType = z.infer<typeof GetAppointmentResponse>;
export type CreateAppointmentRequestType = z.infer<typeof CreateAppointmentRequest>;
export type CreateAppointmentResponseType = z.infer<typeof CreateAppointmentResponse>;
export type RescheduleAppointmentRequestType = z.infer<typeof RescheduleAppointmentRequest>;
export type CancelAppointmentRequestType = z.infer<typeof CancelAppointmentRequest>;
export type ApproveAppointmentRequestType = z.infer<typeof ApproveAppointmentRequest>;

// Fee types
export type AppraisalFeeItemDtoType = z.infer<typeof AppraisalFeeItemDto>;
export type AppraisalFeeDtoType = z.infer<typeof AppraisalFeeDto>;
export type GetAppraisalFeesResponseType = z.infer<typeof GetAppraisalFeesResponse>;
// export type CreateAppraisalFeeRequestType = z.infer<typeof CreateAppraisalFeeRequest>;
// export type CreateAppraisalFeeResponseType = z.infer<typeof CreateAppraisalFeeResponse>;
export type ApproveFeeItemRequestType = z.infer<typeof ApproveFeeItemRequest>;
export type RejectFeeItemRequestType = z.infer<typeof RejectFeeItemRequest>;
export type RecordPaymentRequestType = z.infer<typeof RecordPaymentRequest>;
export type UpdatePaymentRequestType = z.infer<typeof UpdatePaymentRequest>;
export type AddFeeItemRequestType = z.infer<typeof AddFeeItemRequest>;
export type UpdateFeeItemRequestType = z.infer<typeof UpdateFeeItemRequest>;

// Document Checklist types
export type DocumentChecklistItemDtoType = z.infer<typeof DocumentChecklistItemDto>;
export type PropertyTypeDocumentGroupDtoType = z.infer<typeof PropertyTypeDocumentGroupDto>;
export type GetDocumentChecklistResponseType = z.infer<typeof GetDocumentChecklistResponse>;
export type DocumentTypeDtoType = z.infer<typeof DocumentTypeDto>;
export type GetDocumentTypesResponseType = z.infer<typeof GetDocumentTypesResponse>;
export type DocumentRequirementDtoType = z.infer<typeof DocumentRequirementDto>;
export type GetDocumentRequirementsResponseType = z.infer<typeof GetDocumentRequirementsResponse>;

// Gallery types
export type GalleryPhotoDtoType = z.infer<typeof GalleryPhotoDto>;
export type GetGalleryPhotosResultType = z.infer<typeof GetGalleryPhotosResult>;
export type AddGalleryPhotoRequestType = z.infer<typeof AddGalleryPhotoRequest>;
export type AddGalleryPhotoResponseType = z.infer<typeof AddGalleryPhotoResponse>;
export type UpdateGalleryPhotoRequestType = z.infer<typeof UpdateGalleryPhotoRequest>;
export type UpdateGalleryPhotoResponseType = z.infer<typeof UpdateGalleryPhotoResponse>;
// export type MarkPhotoForReportRequestType = z.infer<typeof MarkPhotoForReportRequest>;
// export type MarkPhotoForReportResultType = z.infer<typeof MarkPhotoForReportResult>;
// export type UnmarkPhotoFromReportResultType = z.infer<typeof UnmarkPhotoFromReportResult>;
export type LinkPhotoToPropertyRequestType = z.infer<typeof LinkPhotoToPropertyRequest>;
export type LinkPhotoToPropertyResponseType = z.infer<typeof LinkPhotoToPropertyResponse>;

// Photo Topic types
export type TopicPhotoDtoType = z.infer<typeof TopicPhotoDto>;
export type PhotoTopicDtoType = z.infer<typeof PhotoTopicDto>;
export type GetPhotoTopicsResultType = z.infer<typeof GetPhotoTopicsResult>;
export type CreatePhotoTopicRequestType = z.infer<typeof CreatePhotoTopicRequest>;
export type CreatePhotoTopicResultType = z.infer<typeof CreatePhotoTopicResult>;
export type UpdatePhotoTopicRequestType = z.infer<typeof UpdatePhotoTopicRequest>;
export type UpdatePhotoTopicResultType = z.infer<typeof UpdatePhotoTopicResult>;
export type AssignPhotoToTopicRequestType = z.infer<typeof AssignPhotoToTopicRequest>;
export type AssignPhotoToTopicResultType = z.infer<typeof AssignPhotoToTopicResult>;

// Property photos & DnD reorder/move
export type PropertyPhotoDtoType = z.infer<typeof PropertyPhotoDto>;
export type ReorderPropertiesInGroupRequestType = z.infer<typeof ReorderPropertiesInGroupRequest>;
export type ReorderPropertiesInGroupResponseType = z.infer<typeof ReorderPropertiesInGroupResponse>;
export type MovePropertyToGroupRequestType = z.infer<typeof MovePropertyToGroupRequest>;
export type MovePropertyToGroupResponseType = z.infer<typeof MovePropertyToGroupResponse>;
export type RemovePropertyFromGroupResponseType = z.infer<typeof RemovePropertyFromGroupResponse>;
export type SetPropertyThumbnailResultType = z.infer<typeof SetPropertyThumbnailResult>;
export type UnsetPropertyThumbnailResultType = z.infer<typeof UnsetPropertyThumbnailResult>;

// Law and Regulation types
export type LawAndRegulationImageDtoType = z.infer<typeof LawAndRegulationImageDto>;
export type LawAndRegulationDtoType = z.infer<typeof LawAndRegulationDto>;
export type GetLawAndRegulationsResultType = z.infer<typeof GetLawAndRegulationsResult>;
export type LawAndRegulationImageInputType = z.infer<typeof LawAndRegulationImageInput>;
export type LawAndRegulationItemInputType = z.infer<typeof LawAndRegulationItemInput>;
export type SaveLawAndRegulationsRequestType = z.infer<typeof SaveLawAndRegulationsRequest>;
export type SaveLawAndRegulationsResponseType = z.infer<typeof SaveLawAndRegulationsResponse>;

// Market Comparable Factor types (for template management)
export type CreateMarketComparableFactorRequestType = z.infer<
  typeof CreateMarketComparableFactorRequest
>;
export type UpdateMarketComparableFactorRequestType = z.infer<
  typeof UpdateMarketComparableFactorRequest
>;

// Property group types (schemas existed but were never exported as named types)
export type PropertyGroupDtoType = z.infer<typeof PropertyGroupDto>;
export type GetPropertyGroupsResponseType = z.infer<typeof GetPropertyGroupsResponse>;
export type PropertyGroupItemDtoType = z.infer<typeof PropertyGroupItemDto>;
export type GetPropertyGroupByIdResponseType = z.infer<typeof GetPropertyGroupByIdResponse>;

// Vehicle / Vessel property types (schemas existed but were never exported — needed to
// build GET hooks for the appraisal-side vehicle/vessel property, which property.ts lacks)
export type GetVehiclePropertyResponseType = z.infer<typeof GetVehiclePropertyResponse>;
export type GetVesselPropertyResponseType = z.infer<typeof GetVesselPropertyResponse>;
export type UpdateVehiclePropertyRequestType = z.infer<typeof UpdateVehiclePropertyRequest>;
export type UpdateVesselPropertyRequestType = z.infer<typeof UpdateVesselPropertyRequest>;

// Appraisal Data Correction types
export type LandTitleCorrectionRequestType = z.infer<typeof LandTitleCorrectionRequest>;
export type LandCorrectionRequestType = z.infer<typeof LandCorrectionRequest>;
export type BuildingCorrectionRequestType = z.infer<typeof BuildingCorrectionRequest>;
export type CondoCorrectionRequestType = z.infer<typeof CondoCorrectionRequest>;
export type VehicleCorrectionRequestType = z.infer<typeof VehicleCorrectionRequest>;
export type VesselCorrectionRequestType = z.infer<typeof VesselCorrectionRequest>;
export type MachineryCorrectionRequestType = z.infer<typeof MachineryCorrectionRequest>;
export type LeaseAgreementCorrectionRequestType = z.infer<typeof LeaseAgreementCorrectionRequest>;
export type CorrectPropertyDataRequestType = z.infer<typeof CorrectPropertyDataRequest>;
export type CorrectPropertyDataResponseType = z.infer<typeof CorrectPropertyDataResponse>;
export type PropertyCorrectionChangeDtoType = z.infer<typeof PropertyCorrectionChangeDto>;
export type PropertyCorrectionDtoType = z.infer<typeof PropertyCorrectionDto>;
export type GetPropertyCorrectionsResponseType = z.infer<typeof GetPropertyCorrectionsResponse>;

// Market Comparable Template detail types
export type MarketComparableTemplateDetailDtoType = z.infer<
  typeof MarketComparableTemplateDetailDto
>;
export type CreateMarketComparableTemplateRequestType = z.infer<
  typeof CreateMarketComparableTemplateRequest
>;
export type UpdateMarketComparableTemplateRequestType = z.infer<
  typeof UpdateMarketComparableTemplateRequest
>;
export type TemplateFactorDtoType = z.infer<typeof TemplateFactorDto>;
export type AddFactorToTemplateRequestType = z.infer<typeof AddFactorToTemplateRequest>;

// Comparative Analysis Template types
export type TemplateDtoType = z.infer<typeof TemplateDto>;
export type GetComparativeAnalysisTemplateByIdResponseType = z.infer<
  typeof GetComparativeAnalysisTemplateByIdResponse
>;
export type GetComparativeAnalysisTemplatesResponseType = z.infer<
  typeof GetComparativeAnalysisTemplatesResponse
>;
export type CreateComparativeAnalysisTemplateRequestType = z.infer<
  typeof CreateComparativeAnalysisTemplateRequest
>;
export type CreateComparativeAnalysisTemplateResponseType = z.infer<
  typeof CreateComparativeAnalysisTemplateResponse
>;
export type UpdateComparativeAnalysisTemplateRequestType = z.infer<
  typeof UpdateComparativeAnalysisTemplateRequest
>;
export type TemplateFactorDto2Type = z.infer<typeof TemplateFactorDto2>;
export type AddFactorToTemplateRequest2Type = z.infer<typeof AddFactorToTemplateRequest2>;
