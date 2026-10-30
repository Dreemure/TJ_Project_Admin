# TJ_Project_Api — HTTP API surface inventory (for the admin frontend)

Read-only inventory of `TJ_Project_Api\` on 2026-10-12. Every path below was read out of the controller file
cited above its table, then translated to its **user-visible** form through the gateway rules in
`TJ_Project_Api\docker\nacos\gateway-service.yaml` (StripPrefix=1). No path in this document is guessed.

Scope note: only services with HTTP controllers are listed; `tj-common`, `tj-microservice-sdk` and
`tj-gateway` expose no business endpoints (gateway own endpoints: `/actuator/**`, `/doc.html` knife4j
aggregation only).

---

## 1. Gateway facts

Source: `TJ_Project_Api\docker\nacos\gateway-service.yaml`, `TJ_Project_Api\tj-gateway\src\main\resources\application.yaml`,
`TJ_Project_Api\tj-gateway\src\main\java\com\tjxt\tjgateway\Filter\{JwtAuthenticationFilter,RequestIdRelayFilter}.java`,
`TJ_Project_Api\docs\authentication.md`.

| Fact | Value |
| --- | --- |
| Gateway port / base URL | `10010` → `http://127.0.0.1:10010` |
| Route predicate | `Path=/<prefix>/**` per route; `default-filters: StripPrefix=1` removes **exactly one** path segment before forwarding |
| URL shape | `http://127.0.0.1:10010/<route-prefix>/v2/<controller-path>`; the `/v2` segment belongs to the service controller (`@RequestMapping("/v2/...")`), the prefix belongs to the gateway |
| Route id ≠ prefix ≠ service name | e.g. route `id: order` and route `id: trade` both point at `lb://trade-service`; the prefix is the URL contract, the service name is the Nacos registration name |
| Service discovery | Nacos `127.0.0.1:8848` (`lb://<spring.application.name>`), group `DEFAULT_GROUP`, namespace `public` |
| Internal call marker | Gateway unconditionally sets `x-request-from: gateway` and a fresh `requestId` header; pay callbacks (`/pay/notify/**`, `/pay/v2/notify/**`) are deliberately **not** marked |
| `user-info` header | Gateway strips any client-sent `user-info` and injects `Base64(JSON(LoginUserDTO))`; downstream (SDK `UserContextFilter`) turns it into `SecurityContext` + `UserContext`. **Direct calls to a service port carry no `user-info` ⇒ treated as anonymous** |
| CORS | `globalcors` on `[/**]`: `allowed-origin-patterns: ['*']`, `allowed-methods: GET,POST,DELETE,PUT,OPTIONS`, `allowed-headers: '*'`, `allow-credentials: true`, `max-age: 360000` |
| `Authorization` header | Header name `authorization`. The gateway verifies it as **bare token or `Bearer <token>`** (`AuthConstants.BEARER_PREFIX = "Bearer "`, case-insensitive match, then trimmed) |
| 401 semantics | Missing/invalid token on a non-whitelisted path → HTTP 401 JSON `R{code,msg}`; codes `40101` expired, `40102` invalid, `40100` auth service (JWKS) unavailable, `403` no-permission |
| Whitelist (`tj.auth.exclude-path`) | See table below. Paths are written **as seen by the gateway** (prefix included) |

### 1.1 Route prefixes and ports

| Service | Nacos name | Direct port | Gateway prefix | Controller base paths |
| --- | --- | --- | --- | --- |
| tj-auth | `auth-service` | 10011 | `/auth` | `/v2/accounts`, `/v2/jwks`, `/v2/menus`, `/v2/privileges`, `/v2/roles` |
| tj-user | `user-service` | 10012 | `/user` | `/v2/users`, `/v2/students`, `/v2/teachers`, `/v2/staffs` |
| tj-course | `course-service` | 10013 | `/course` | `/v2/courses`, `/v2/course`, `/v2/catalogues`, `/v2/categorys`, `/v2/evaluations` |
| tj-data | `data-service` | 10014 | `/data` | `/v2/data/board`, `/v2/data/today`, `/v2/data/top10` |
| tj-exam | `exam-service` | 10015 | `/exam` | `/v2/questions`, `/v2/question-biz`, `/v2/exams` |
| tj-learning | `learning-service` | 10016 | `/learning` | `/v2/lessons`, `/v2/learning-records`, `/v2/notes`, `/v2/admin/notes`, `/v2/questions`, `/v2/admin/questions`, `/v2/replies`, `/v2/admin/replies`, `/v2/boards`, `/v2/points`, `/v2/sign-records` |
| tj-media | `media-service` | 10017 | `/media` | `/v2/medias`, `/v2/files` |
| tj-message | `message-service` | 10018 | `/message` | `/v2/notice-tasks`, `/v2/notice-templates`, `/v2/message-templates`, `/v2/sms`, `/v2/sms-platforms`, `/v2/inboxes` |
| tj-pay | `pay-service` | 10019 | `/pay` | `/v2/pay-orders`, `/v2/refund-orders`, `/v2/pay-channels`, `/notify` + `/v2/notify` |
| tj-trade | `trade-service` | 10020 | **`/order` and `/trade`** (two routes, same service) | `/v2/orders`, `/v2/order-details`, `/v2/carts`, `/v2/refund-apply`, `/v2/pay` |
| tj-search | `search-service` | 10021 | `/search` | `/v2/courses`, `/v2/interests`, `/v2/recommend` |
| tj-remark | `remark-service` | 10022 | `/remark` | `/v2/likes`, `/v2/collects` |
| tj-promotion | `promotion-service` | 10023 | `/promotion` | `/v2/coupons`, `/v2/user-coupons`, `/v2/codes` |

Migration note: the legacy admin app (`tj-admin\src\api\*.js`) uses the **old** prefixes `/as /us /cs /ts /ps /prs /ds /es`.
The new gateway uses `/auth /user /course /trade|order /pay /promotion /data /exam`. The legacy URL tail
(`/v2/...` or not) is otherwise the same shape.

### 1.2 Gateway whitelist (no token required) — verbatim from `gateway-service.yaml`

```
/error/**
/auth/v2/jwks
/auth/v2/accounts/login
/auth/v2/accounts/admin/login
/auth/v2/accounts/refresh
/auth/v2/accounts/admin/refresh
/auth/v2/accounts/logout
/auth/v2/key
/user/v2/users/verify-code
/user/v2/users/checkCellphone
/user/v2/students/register
/user/v2/students/password
/pay/notify/**
/pay/v2/notify/**
/doc.html  /webjars/**  /v3/api-docs/**  /swagger-ui/**  /swagger-resources/**  /actuator/**  /favicon.ico
```

Notes:
* Whitelist entries support both `/path` and `METHOD:/path` forms.
* `/auth/v2/key` and the auth-service whitelist entries `/v2/key/ecdsa/**`, `/v2/key/sha3/hash` are **stale**:
  no `KeyController` exists anywhere under `TJ_Project_Api\tj-auth` (only `JwkController`).
* `/user/v2/users/detail/{isStaff}` is **deliberately not** whitelisted (legacy HTTP login path, `@Hidden`).
* `/pay/notify/**` and `/pay/v2/notify/**` are whitelisted because pay channels post to them.

### 1.3 Response envelope (critical)

Source: `tj-common\...\Autoconfigure\Mvc\Advice\WrapperResponseBodyAdvice.java`,
`...\Converter\WrapperResponseMessageConverter.java`, `tj-common\...\Utils\WebUtils.java#isGatewayRequest`.

* A request is "from the gateway" iff header `x-request-from: gateway` (set by `RequestIdRelayFilter`).
* For such requests every controller return value that is not already `R` is wrapped:
  `R<T>{ code:int(=200 ok), msg:String("OK"), data:T, requestId:String }`; `void`/`null` → `R.ok()` (`data=null`).
* String-returning endpoints (e.g. login access token, upload signature) are serialized as JSON inside `R.data`
  by `WrapperResponseMessageConverter` — **not** as raw text.
* Direct calls to a service port (no `x-request-from`) return the **bare** body, unwrapped — useful for debugging only.
* Dates: global fastjson2 date format `yyyy-MM-dd HH:mm:ss` (`DateUtils.DEFAULT_DATE_TIME_FORMAT`), JVM TZ set to UTC+8.

### 1.4 Authorization reality check (verified, affects every "admin" screen)

* Method-level `@PreAuthorize` exists **only in tj-auth** (`MenuController`, `PrivilegeController`, `RoleController`)
  and uses authorities `menu:view|add|edit|delete`, `privilege:*`, `role:view|add|edit|delete|bind|unbind`.
* The only authorities ever granted are `ROLE_*`: `RoleUtils.resolve(type, roleName)` →
  `ROLE_STAFF|ROLE_STUDENT|ROLE_TEACHER` + `ROLE_<ROLENAME>`, and it is the single mapping entry point used by
  gateway, auth-service and SDK (`tj-common\...\Utils\RoleUtils.java`). **Nothing grants `menu:view`-style authorities**,
  so those 20 auth endpoints can never pass `hasAuthority(...)` today → expect HTTP 403 for all of them.
* No other service has role guards at all: business endpoints are gated only by "logged in" + the runtime Redis
  privilege table (`auth:privileges`, maintained by `PrivilegeController`; unmatched path ⇒ login-only).
* The seeded privilege rows (`db\schema.sql` L202-215, L278-295) use **pre-`/v2` paths** (`/courses/page`, `/staffs`,
  `/users/{id}/password/default`, …), which do not match the new `/v2/...` paths, so effectively **no path-level role
  gating is active**. A logged-in student can call admin endpoints such as `/course/v2/courses/page`,
  `/trade/v2/order-details/page`, `/course/v2/courses/upShelf`, `/promotion/v2/coupons/{id}/issue`.
  The admin frontend must hide admin features client-side; the backend will not enforce it.

---

## 2. Endpoint inventory

### 2.0 Type dictionary (field names and Java types, verbatim)

Common wrappers:
* `PageQuery{ pageNo:Integer=1, pageSize:Integer=20, isAsc:Boolean=true, sortBy:String }` — all `*PageQuery` extend it unless stated.
* `PageDTO<T>{ total:Long, pages:Long, list:List<T> }`.
* `R<T>{ code:int, msg:String, data:T, requestId:String }`.
* `BaseDTO{ creater:Long, updater:Long, createTime:LocalDateTime, updateTime:LocalDateTime }` (extended by message DTOs).

tj-auth (`tj-auth\...\Model\`): `MenuDTO{id:Long,parentId:Long,label:String,path:String,icon:String,priority:Integer}`,
`PrivilegeDTO{id:Long,menuId:Long,intro:String,method:String,uri:String,internal:Boolean}`,
`PrivilegeRoleDTO{id:Long,antPath:String,internal:Boolean,roles:Set<Long>}`,
`LoginRecordVO{userId:Long,loginTime:LocalDateTime,logoutTime:LocalDateTime,loginDate:LocalDate,duration:Long,ipv4:String}`,
`MenuOptionVO{id:Long,parentId:Long,label:String,icon:String,hasChildren:Boolean,priority:Integer,subMenus:List<MenuOptionVO>}`,
`PrivilegeOptionVO{id:Long,intro:String,checked:Boolean}`, `RoleDTO{id:Long,code:String,name:String}` (SDK auth package).

tj-user: `UserDTO{id:Long,cellPhone:String,name:String,type:Integer,roleId:Long,icon:String,job:String,intro:String,photo:String,username:String,email:String,qq:String,province:String,city:String,district:String,gender:Integer}`,
`UserFormDTO extends UserDTO{oldPassword:String,password:String}`, `UserPageQuery extends PageQuery{status:Integer,name:String,phone:String}`,
`StudentFormDTO{cellPhone:String,password:String,code:String}`, `UpdatePhoneDTO{cellPhone:String}`,
`UserDetailVO{id:Long,name:String,icon:String,cellPhone:String,username:String,email:String,qq:String,intro:String,province:String,city:String,district:String,gender:Integer,createTime:LocalDateTime,roleName:String}`,
`StudentPageVo{id:Long,name:String,icon:String,cellPhone:String,gender:Integer,courseAmount:Integer,createTime:LocalDateTime,status:Integer}`,
`TeacherPageVO{id:Long,name:String,icon:String,cellPhone:String,job:String,intro:String,courseAmount:Integer,examQuestionAmount:Integer,createTime:LocalDateTime,status:Integer,photo:String}`,
`StaffVO{id:Long,icon:String,cellPhone:String,name:String,roleId:Long,roleName:String,createTime:LocalDateTime,status:Integer}`,
`LoginUserDTO{userId:Long,type:Integer,roleId:Long,roleName:String,rememberMe:Boolean}`,
`LoginFormDTO{type:Integer,username:String,cellPhone:String,password:String,rememberMe:Boolean=false}`.

tj-course: `CourseBaseInfoSaveDTO{id:Long,name:String,thirdCateId:Long,coverUrl:String,free:Boolean,price:Integer,purchaseStartTime:LocalDateTime,purchaseEndTime:LocalDateTime,introduce:String,usePeople:String,detail:String,validDuration:Integer}`,
`CourseSaveVO{id:Long}`, `CataSaveDTO{id:Long,type:Integer,name:String,index:Integer,sections:List<CataSaveDTO>}`,
`CourseMediaDTO{cataId:Long,mediaId:Long,trailer:Boolean,videoName:String,mediaDuration:Integer}`, `CataSubjectDTO{subjectIds:List<Long>,cataId:Long}`,
`CourseTeacherSaveDTO{id:Long,teachers:List<TeacherInfo{id:Long,isShow:Boolean}>}`, `CourseIdDTO{id:Long}`,
`CourseSimpleInfoListDTO{thirdCataIds:List<Long>,ids:List<Long>}`, `CoursePageQuery extends PageQuery{keyword:String,firstCateId:Long,secondCateId:Long,thirdCateId:Long,free:Boolean,status:Integer,courseType:Integer,beginTime:LocalDateTime,endTime:LocalDateTime}`,
`CategoryListDTO{status:Integer,name:String}`, `CategoryAddDTO{parentId:Long,name:String,index:Integer}`,
`CategoryUpdateDTO{id:Long,name:String,index:Integer}`, `CategoryDisableOrEnableDTO{id:Long,status:Integer}`,
`CateSimpleInfoDTO{firstCateId:Long,secondCateId:Long,thirdCateId:Long}`,
`CourseEvaluationFormDTO{courseId:Long,score:Integer,content:String,anonymous:Boolean}`,
`CourseEvaluationPageQuery extends PageQuery{courseId:Long}`,
`CourseBaseInfoVO{id:Long,firstCateId:Long,secondCateId:Long,thirdCateId:Long,createrName:String,creater:Long,createTime:LocalDateTime,coverUrl:String,updateTime:LocalDateTime,updaterName:String,updater:Long,cataTotalNum:Integer,coureScore:Double,score:Integer,enrollNum:Integer,studyNum:Integer,refundNum:Integer,realPayAmount:Integer,name:String,cateNames:String,price:Integer,purchaseStartTime:LocalDateTime,purchaseEndTime:LocalDateTime,validDuration:Integer,introduce:String,usePeople:String,detail:String,canUpdate:Boolean,free:Boolean,step:Integer,status:Integer}`,
`CoursePageVO{id:Long,name:String,price:Long,coverUrl:String,categories:String,sections:Integer,sold:Integer,score:Integer,status:Integer,updaterName:String,updateTime:LocalDateTime,step:Integer,publishTime:LocalDateTime,purchaseEndTime:LocalDateTime}`,
`CourseAndSectionVO{id:Long,name:String,coverUrl:String,sections:Integer,teacherIcon:String,teacherName:String,lessonId:Long,latestSectionId:Long,chapters:List<ChapterVO>}`,
`ChapterVO{id:Long,index:Integer,name:String,mediaDuration:Integer,sections:List<SectionVO>}`,
`SectionVO{id:Long,name:String,index:Integer,type:Integer,mediaDuration:Integer,mediaId:Long,trailer:Boolean,subjectNum:Integer,hasTest:Boolean,moment:Integer,finished:Boolean}`,
`CataVO{id:Long,index:Integer,name:String,mediaDuration:Integer,trailer:Boolean,mediaName:String,mediaId:Long,type:Integer,subjectNum:Integer,totalScore:Integer,canUpdate:Boolean,sections:List<CataVO>,maxIndexOnShelf:Integer,maxSectionIndexOnShelf:Integer}`,
`CataSimpleInfoVO{id:Long,name:String,index:String,cIndex:Integer,chapterIndex:Integer}`,
`CataSimpleSubjectVO{cataId:Long,subjects:List<SubjectInfo{id:Long,name:String}>,id:Long,name:String}`,
`CourseTeacherVO{id:Long,icon:String,photo:String,name:String,introduce:String,isShow:Boolean,job:String}`,
`CourseSimpleInfoVO{id:Long,name:String,coverUrl:String,price:Integer,firstCateId:Long,secondCateId:Long,thirdCateId:Long,sectionNum:Integer,validDuration:Integer,purchaseEndTime:LocalDateTime}`,
`CourseEvaluationVO{id:Long,courseId:Long,score:Integer,content:String,anonymous:Boolean,userName:String,userIcon:String,createTime:LocalDateTime}`,
`CourseEvaluationSummaryVO{courseId:Long,avgScore:Double,total:Long,goodRate:Integer}`,
`CategoryVO{id:Long,name:String,thirdCategoryNum:Integer,courseNum:Integer,status:Integer,statusDesc:String,createTime:LocalDateTime,updateTime:LocalDateTime,index:Integer,parentId:Long,level:Integer,children:List<CategoryVO>}`,
`CategoryInfoVO{id:Long,name:String,status:Integer,statusDesc:String,createTime:LocalDateTime,updateTime:LocalDateTime,categoryLevel:Integer,firstCategoryName:String,secondCategoryName:String,index:Integer}`,
`SimpleCategoryVO{id:Long,name:String,children:List<SimpleCategoryVO>,level:Integer,parentId:Long}`, `NameExistVO{existed:Boolean}`, `CourseCataIdVO{id:Long}`,
SDK-side: `CourseDTO{id,name,categoryIdLv1/Lv2/Lv3,coverUrl,createTime,updateTime,price:Integer,duration:Integer,validDuration:Integer,free:Boolean,publishTime,sections:Integer,status:Byte,teacher:Long,courseType:Integer,updater:Long,step:Integer,sold:Integer,score:Integer,enable:Integer}`,
`CourseFullInfoDTO{id:Long,name:String,coverUrl:String,price:Integer,firstCateId:Long,secondCateId:Long,thirdCateId:Long,sectionNum:Integer,purchaseEndTime:LocalDateTime,validDuration:Integer,chapters:List<CatalogueDTO>,teacherIds:List<Long>}`,
`CatalogueDTO{id,index,name,mediaDuration,trailer,mediaName,mediaId,type,subjectNum,totalScore,canUpdate,sections:List<CatalogueDTO>}`,
`SectionInfoDTO{courseId:Long,mediaId:Long,trailer:Boolean,freeDuration:Integer}`, `MediaQuoteDTO{mediaId:Long,quoteNum:Integer}`,
`SubNumAndCourseNumDTO{teacherId:Long,courseNum:Integer,subjectNum:Integer}`.

tj-media: `MediaQuery extends PageQuery{name:String}`, `MediaUploadResultDTO{fileId:String,mediaUrl:String,coverUrl:String}`,
`MediaDTO{id:Long,filename:String,duration:Float,size:Long}`, `FileDTO{id:Long,filename:String,path:String}`,
`MediaVO{id:Long,filename:String,coverUrl:String,duration:Float,size:Long,useTimes:Integer,status:Integer,createTime:LocalDateTime,creater:String}`,
`VideoPlayVO{fileId:String,signature:String,mediaUrl:String}`.

tj-search: `CoursePageQuery extends PageQuery{keyword:String,categoryIdLv1:Long,categoryIdLv2:Long,categoryIdLv3:Long,free:Boolean,status:Integer,type:Integer,beginTime:LocalDateTime,endTime:LocalDateTime}`,
`CourseVO{id:Long,name:String,price:Long,teacher:String,icon:String,duration:Integer,coverUrl:String,sections:Integer,sold:Integer}`, `CategoryBasicDTO{id:Long,name:String,parentId:Long}`.

tj-exam: `QuestionFormDTO{id:Long,name:String,type:Integer,cateIds:List<Long>,difficulty:Integer,score:Integer,options:List<String>,answer:String,analysis:String}`,
`QuestionPageQuery extends PageQuery{cateIds:List<Long>,types:List<Integer>,difficulty:Integer,keyword:String,creater:Long}`,
`QuestionPageVO{id:Long,name:String,type:Integer,categories:List<String>,difficulty:Integer,score:Integer,useTimes:Integer,answerTimes:Integer,updater:String,updateTime:LocalDateTime}`,
`QuestionDetailVO{id,name,type,cateId1,cateId2,cateId3:Long,categories:List<String>,difficulty,score,useTimes,correctTimes,answerTimes:Integer,updater:String,updateTime:LocalDateTime,options:List<String>,answer:String,analysis:String}`,
`QuestionDTO{id:Long,name:String,type:String,difficulty:Integer,score:Integer,options:List<String>,answer:String,analysis:String}`,
`QuestionBizDTO{bizId:Long,questionId:Long}`, `ExamFormDTO{sectionId:Long,type:Integer,courseId:Long}`,
`ExamSubmitDTO{id:Long,examDetails:List<ExamDetailFormDTO{questionId:Long,answer:String,questionType:Integer}>}`,
`ExamRecordPageQuery extends PageQuery{}`, `ExamVO{examId:Long,questions:List<ExamQuestionVO>}`,
`ExamQuestionVO{id:Long,name:String,type:Integer,score:Integer,options:List<ExamOptionVO{key:String,content:String}>,analysis:String}`,
`ExamResultVO{score:Integer,passed:Boolean}`,
`ExamRecordVO{id,examName,courseName,sectionName:String,score,totalScore:Integer,passed:Boolean,duration:Integer,commitTime:LocalDateTime,examType:Integer}`,
`ExamRecordDetailVO{...同ExamRecordVO...,details:List<ExamRecordDetailItemVO>}`,
`ExamRecordDetailItemVO{questionId:Long,questionName:String,questionType:Integer,options:List<String>,answer:String,correctAnswer:String,analysis:String,score:Integer,isCorrect:Boolean}`.

tj-learning: `LearningPlanDTO{courseId:Long,freq:Integer}`, `LearningRecordFormDTO{sectionType:Section.SectionType,lessonId:Long,sectionId:Long,duration:Integer,moment:Integer,commitTime:LocalDateTime}`,
`NoteFormDTO{id:Long,content:String,noteMoment:Integer,isPrivate:Boolean,courseId:Long,chapterId:Long,sectionId:Long}`,
`NotePageQuery extends PageQuery{courseId:Long,sectionId:Long,onlyMine:Boolean=false}`, `NoteAdminPageQuery extends PageQuery{name:String,hidden:Boolean,beginTime:LocalDateTime,endTime:LocalDateTime}`,
`QuestionFormDTO{courseId:Long,chapterId:Long,sectionId:Long,title:String,description:String,anonymity:Boolean}`,
`QuestionPageQuery extends PageQuery{courseId:Long,sectionId:Long,onlyMine:Boolean=false}`, `QuestionAdminPageQuery extends PageQuery{courseName:String,status:Integer,beginTime:LocalDateTime,endTime:LocalDateTime}`,
`ReplyDTO{content:String,anonymity:Boolean,questionId:Long,answerId:Long,targetReplyId:Long,targetUserId:Long,isStudent:Boolean=true}`, `ReplyPageQuery extends PageQuery{questionId:Long,answerId:Long}`,
`PointsBoardQuery extends PageQuery{season:Long}`,
`LearningLessonVO{id:Long,courseId:Long,courseName:String,courseCoverUrl:String,sections:Integer,status:LessonStatus,learnedSections:Integer,courseAmount:Integer,createTime:LocalDateTime,expireTime:LocalDateTime,weekFreq:Integer,planStatus:PlanStatus,latestSectionName:String,latestSectionIndex:Integer}`,
`LearningPlanPageVO extends PageDTO<LearningPlanVO>{weekPoints:Integer,weekFinished:Integer,weekTotalPlan:Integer}`,
`LearningPlanVO{id:Long,courseId:Long,courseName:String,weekFreq:Integer,sections:Integer,weekLearnedSections:Integer,learnedSections:Integer,latestLearnTime:LocalDateTime}`,
`LearningLessonDTO{id:Long,latestSectionId:Long,records:List<LearningRecordDTO{sectionId:Long,moment:Integer,finished:Boolean}>}`,
`NoteVO{id:Long,content:String,noteMoment:Integer,isPrivate:Boolean,isGathered:Boolean,authorId:Long,authorName:String,authorIcon:String,createTime:LocalDateTime,liked:Boolean,likedTimes:Integer}`,
`NoteAdminVO{id:Long,courseName:String,chapterName:String,sectionName:String,content:String,hidden:Boolean,authorName:String,createTime:LocalDateTime}`,
`NoteAdminDetailVO{id,courseName,chapterName,sectionName,categoryNames:String,content:String,noteMoment:Integer,usedTimes:Integer,hidden:Boolean,authorName:String,authorPhone:String,createTime:LocalDateTime,gathers:List<String>}`,
`QuestionVO{id:Long,title:String,description:String,answerTimes:Integer,createTime:LocalDateTime,anonymity:Boolean,userId:Long,userName:String,userIcon:String,latestReplyContent:String,latestReplyUser:String}`,
`QuestionAdminVO{id:Long,title:String,description:String,answerTimes:Integer,createTime:LocalDateTime,status:Integer,hidden:Boolean,userName:String,userIcon:String,courseName:String,teacherName:String,chapterName:String,sectionName:String,categoryName:String}`,
`ReplyVO{id:Long,content:String,anonymity:Boolean,hidden:Boolean,replyTimes:Integer,createTime:LocalDateTime,userId:Long,userName:String,userIcon:String,userType:Integer,liked:Boolean,likedTimes:Integer,targetUserName:String}`,
`PointsBoardVO{rank:Integer,points:Integer,boardList:List<PointsBoardItemVO{points:Integer,rank:Integer,name:String}>}`,
`PointsBoardSeasonVO{id:Integer,name:String,beginTime:LocalDate,endTime:LocalDate}`, `PointsStatisticsVO{type:String,points:Integer,maxPoints:Integer}`,
`SignResultVO{signDays:Integer,signPoints:Integer=1,rewardPoints:Integer}`.

tj-remark: `LikeRecordFormDTO{bizId:Long,bizType:String,liked:Boolean}`, `CollectFormDTO{bizId:Long,bizType:String,collected:Boolean}`,
`CollectPageQuery extends PageQuery{bizType:String}`, `CollectVO{id:Long,bizId:Long,bizType:String,title:String,coverUrl:String,createTime:LocalDateTime}`.

tj-message: `NoticeTaskFormDTO{id:Long,templateId:Long,bizId:Long,bizType:String,name:String,partial:Boolean,pushTime:LocalDateTime,maxTimes:Integer,interval:Long,expireTime:LocalDateTime}`,
`NoticeTaskDTO extends BaseDTO{...同表单...,finished:Boolean}`, `NoticeTaskPageQuery extends PageQuery{finished:Boolean,keyword:String,minPushTime:LocalDateTime,maxPushTime:LocalDateTime}`,
`NoticeTemplateFormDTO{id:Long,name:String,code:String,type:Integer,status:Integer,title:String,content:String,isSmsTemplate:Boolean,messageTemplates:List<MessageTemplateFormDTO>,deleteMessageTemplates:List<Long>}`,
`NoticeTemplateDTO extends BaseDTO{...同上无两个List...,}`, `NoticeTemplatePageQuery extends PageQuery{status:Integer,keyword:String}`,
`MessageTemplateFormDTO{id:Long,platformCode:String,signName:String,thirdTemplateCode:String,status:Integer,name:String,content:String}`,
`MessageTemplateDTO extends BaseDTO{id:Long,platformCode:Long,platformName:String,name:String,content:String,signName:String,thirdTemplateCode:String,status:Integer}`,
`MessageTemplatePageQuery extends PageQuery{thirdPlatformId:Long,status:Integer,keyword:String}`,
`SmsThirdPlatformFormDTO{id:Long,name:String,code:String,priority:Integer,status:Integer}`, `SmsThirdPlatformDTO extends BaseDTO{...同表单...}`,
`SmsThirdPlatformPageQuery extends PageQuery{status:Integer,keyword:String}`,
`SmsInfoDTO{templateCode:String,phones:Iterable<String>,templateParams:Map<String,String>}`,
`UserInboxFormDTO{userId:Long,content:String,bizId:Long,bizType:String}`,
`UserInboxDTO{id:Long,type:Integer,title:String,content:String,bizId:Long,bizType:String,bizExt:String,read:Boolean,createTime:LocalDateTime,senderName:String,senderIcon:String}`,
`UserInboxQuery extends PageQuery{type:Integer,read:Boolean}`.

tj-pay: `PayApplyFormDTO{bizOrderNo:Long,bizUserId:Long,amount:Integer,payChannelCode:String,payType:Integer,orderInfo:String}`,
`PayResultDTO{status:int,msg:String,bizOrderId:Long,payOrderNo:Long,payChannel:String,successTime:LocalDateTime}`,
`RefundApplyFormDTO{bizOrderNo:Long,bizRefundOrderNo:Long,refundAmount:Integer}`,
`RefundResultDTO{status:int,msg:String,bizPayOrderId:Long,bizRefundOrderId:Long,payOrderNo:Long,refundOrderNo:Long,payChannel:String,refundChannel:String}`,
`PayChannelDTO{id:Long,name:String,channelCode:String,channelPriority:Integer,channelIcon:String,status:Integer}`.

tj-trade: `PlaceOrderDTO{courseIds:List<Long>,couponIds:List<Long>,orderId:Long}`, `OrderPageQuery extends PageQuery{status:Integer}`,
`OrderDetailPageQuery extends PageQuery{id:Long,status:Integer,refundStatus:Integer,payChannel:String,mobile:String,orderStartTime:LocalDateTime,orderEndTime:LocalDateTime}`,
`RefundApplyPageQuery extends PageQuery{id:Long,refundStatus:Integer,orderDetailId:Long,orderId:Long,mobile:String,applyStartTime:LocalDateTime,applyEndTime:LocalDateTime}`,
`RefundFormDTO{orderDetailId:Long,refundReason:String,questionDesc:String}`, `ApproveFormDTO{id:Long,approveType:Integer,approveOpinion:String,remark:String}`,
`RefundCancelDTO{id:Long,orderDetailId:Long}`, `CartsAddDTO{courseId:Long}`, `PayApplyFormDTO{orderId:Long,payChannelCode:String}`,
`OrderVO{id:Long,createTime:LocalDateTime,realAmount:Integer,totalAmount:Integer,couponDesc:String,discountAmount:Double,status:Integer,statusDesc:String,message:String,progressNodes:List<OrderProgressNodeVO>,details:List<OrderDetailVO>}`,
`OrderProgressNodeVO{name:String,time:LocalDateTime}`,
`OrderDetailVO{id:Long,orderId:Long,courseId:Long,name:String,coverUrl:String,price:Integer,realPayAmount:Integer,refundStatus:Integer,couponDesc:String,canRefund:Boolean}`,
`OrderPageVO{id:Long,createTime:LocalDateTime,realAmount:Integer,totalAmount:Integer,status:Integer,statusDesc:String,details:List<OrderDetailVO>}`,
`OrderConfirmVO{orderId:Long,totalAmount:Integer,discounts:List<CouponDiscountDTO>,courses:List<OrderCourseVO>}`,
`OrderCourseVO{id:Long,name:String,coverUrl:String,price:Integer}`,
`PlaceOrderResultVO{orderId:Long,payAmount:Integer,payOutTime:LocalDateTime,status:Integer}`,
`OrderDetailPageVO{id:Long,orderId:Long,name:String,mobile:String,price:Integer,realPayAmount:Integer,status:Integer,statusDesc:String,refundStatus:Integer,refundStatusDesc:String,createTime:LocalDateTime,payChannel:String}`,
`OrderDetailAdminVO{id:Long,orderId:Long,refundApplyId:Long,payOrderNo:Long,refundOrderNo:Long,studentName:String,mobile:String,refundProposerName:String,payChannel:String,refundChannel:String,failedReason:String,refundReason:String,refundMessage:String,remark:String,status:Integer,refundStatus:Integer,message:String,nodes:List<OrderProgressNodeVO>,name:String,price:Integer,realPayAmount:Integer,couponDesc:String,discountAmount:Integer,studyValidTime:LocalDateTime,canRefund:Boolean}`,
`RefundApplyPageVO{id:Long,orderDetailId:Long,orderId:Long,refundAmount:Integer,proposerName:String,proposerMobile:String,status:Integer,refundStatusDesc:String,createTime:LocalDateTime,approverName:String,approveTime:String,refundSuccessTime:LocalDateTime}`,
`RefundApplyVO{id,orderDetailId,orderId:Long,payOrderNo:Long,payChannel:String,refundChannel:String,refundOrderNo:Long,refundReason:String,questionDesc:String,studentName:String,mobile:String,refundProposerName:String,orderTime,paySuccessTime,createTime,approveTime:LocalDateTime,message:String,approveOpinion:String,remark:String,name:String,price:Integer,realPayAmount:Integer,couponDesc:String,discountAmount:Integer,status:Integer,failedReason:String}`,
`CartVO{id:Long,courseId:Long,courseName:String,coverUrl:String,price:Integer,nowPrice:Integer,expired:Boolean,courseValidDate:LocalDateTime}`,
`PayChannelVO{id:Long,name:String,channelCode:String,channelPriority:Integer,channelIcon:String}`,
`CouponDiscountDTO{discountAmount:Integer,discountDetail:Map<Long,Integer>}`, `OrderCourseDTO{id:Long,cateId:Long,price:Integer}`,
`OrderCouponDTO{userCouponIds:List<Long>,courseList:List<OrderCourseDTO>}`.

tj-promotion: `CouponFormDTO{id:Long,name:String,specific:Boolean,scopes:List<Long>,discountType:DiscountType,thresholdAmount:Integer,discountValue:Integer,maxDiscountAmount:Integer,totalNum:Integer,userLimit:Integer,obtainWay:ObtainType}`,
`CouponIssueFormDTO{id:Long,issueBeginTime:LocalDateTime,issueEndTime:LocalDateTime,termDays:Integer,termBeginTime:LocalDateTime,termEndTime:LocalDateTime}`,
`CouponQuery extends PageQuery{type:Integer,status:Integer,name:String}`, `UserCouponQuery extends PageQuery{status:Integer}`, `CodeQuery extends PageQuery{couponId:Long,status:Integer}`,
`CouponPageVO{id:Long,name:String,specific:Boolean,discountType:DiscountType,thresholdAmount:Integer,discountValue:Integer,maxDiscountAmount:Integer,obtainWay:ObtainType,usedNum:Integer,issueNum:Integer,totalNum:Integer,createTime:LocalDateTime,issueBeginTime:LocalDateTime,issueEndTime:LocalDateTime,termDays:Integer,termBeginTime:LocalDateTime,termEndTime:LocalDateTime,status:CouponStatus}`,
`CouponDetailVO{id,name:String,scopes:List<CouponScopeVO{id:Long,name:String}>,discountType,thresholdAmount,discountValue,maxDiscountAmount:Integer,issueBeginTime,issueEndTime:LocalDateTime,termDays:Integer,termBeginTime,termEndTime:LocalDateTime,totalNum:Integer,userLimit:Integer,obtainWay:ObtainType}`,
`CouponVO{id:Long,name:String,specific:Boolean,discountType:DiscountType,thresholdAmount:Integer,discountValue:Integer,maxDiscountAmount:Integer,termDays:Integer,termEndTime:LocalDateTime,available:Boolean,received:Boolean}`,
`ExchangeCodeVO{id:Integer,code:String}`.

tj-data: `TodayDataVO{visits:Double,orderAmount:Double,orderNum:Integer,stuNewNum:Integer}`,
`TodayDataDTO{version:Integer,visits:Double,orderAmount:Double,orderNum:Integer,stuNewNum:Integer}`,
`EchartsVO{xAxis:List<AxisVO>,yAxis:List<AxisVO>,series:List<SerierVO>}`,
`AxisVO{type:String,max:Double,min:Double,average:Double,data:List<?>,interval:Double}`,
`SerierVO{name:String,type:String,data:List<?>,max:String,min:String}`,
`Top10DataVO{hot:List<CourseInfo>,hotSales:List<CourseInfo>}`, `CourseInfo{category:String,name:String,newStuNum:Integer,orderAmount:Double}`,
`Top10DataSetDTO{version:Integer=0,data:List<Top10DataSetUnitDTO{category:String,name:String,newStuNum:Integer,orderAmount:Double}>}`,
`BoardDataSetDTO{version:Integer,type:Integer,data:List<Double>}`.

Status enums (for label maps):
`OrderStatus{1待支付,2已支付,3已关闭,4已完成,5已报名,6申请退款}`,
`RefundStatus{1待审批,2学员取消退款,3同意退款,4拒绝退款,5退款成功,6退款失败}`,
`CourseStatus{1待上架,2已上架,3下架,4已完结}`, `UserStatus{0禁止使用,1已激活}`, `UserType{1其他员工,2学生,3老师}`,
`CouponStatus{1待发放,2未开始,3发放中,4发放结束,5暂停}`, `DiscountType{1每满减,2折扣,3无门槛,4满减}`,
`ObtainType{1手动领取,2发放兑换码}`, `UserCouponStatus{1未使用,2已使用,3已过期}`, `ExchangeCodeStatus{1待兑换,2已兑换,3兑换活动已结束}`,
`LessonStatus{0未学习,1学习中,2已学完,3已过期}`, `PlanStatus{0没有计划,1计划进行中}`, `QuestionStatus{0未查看,1已查看}`,
`SectionType{1视频,2考试}`, `NoticeType{0系统通知,1笔记通知,2问答通知,3其它通知,4私信}`, `TemplateStatus{0草稿,1使用中,2停用}`,
`FileStatus{1上传中,2已上传,3已处理}`, pay `PayStatus{0未提交,1待支付,2已关闭,3支付成功}`, pay `RefundStatus{0退款请求未提交,1未知,2退款成功,3退款失败}`.

Values are **cents** for all `*Amount`/`price`/`discountValue` money fields (admin UI divides by 100 —
see `tj-admin\src\api\marketing.js#formatRule`).

---

### 2.1 tj-auth (`/auth`) — `tj-auth\src\main\java\com\tjxt\tjauth\Controller\`

`AccountController.java` — module: auth/login

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/auth/v2/accounts/login` | `loginByPw` | body `LoginFormDTO` | `R<String>` (access token) + `Set-Cookie: refresh` | student-facing (whitelisted) |
| POST | `/auth/v2/accounts/admin/login` | `adminLoginByPw` | body `LoginFormDTO` | `R<String>` + `Set-Cookie: admin-refresh` | admin-only (whitelisted) |
| POST | `/auth/v2/accounts/logout` | `logout` | none (cookies) | `R<Void>` + clears both cookies | both (whitelisted) |
| GET | `/auth/v2/accounts/refresh` | `refreshUserToken` | cookie `refresh` | `R<String>` new access token + new cookie | both (whitelisted) |
| GET | `/auth/v2/accounts/admin/refresh` | `refreshAdminToken` | cookie `admin-refresh` | `R<String>` new access token + new cookie | admin-only (whitelisted) |
| GET | `/auth/v2/accounts/admin/sessions` | `adminSessions` | none | `R<List<AdminSessionVO>>` | authenticated admin session |
| DELETE | `/auth/v2/accounts/admin/sessions/{sessionId}` | `revokeAdminSession` | none | `R<Void>` | authenticated admin session |
| DELETE | `/auth/v2/accounts/admin/sessions/others` | `revokeOtherAdminSessions` | none | `R<Integer>` revoked count | authenticated admin session |
| DELETE | `/auth/v2/accounts/admin/sessions` | `revokeAllAdminSessions` | none | `R<Integer>` revoked count | authenticated admin session |

`JwkController.java` — module: auth (JWKS)

| GET | `/auth/v2/jwks` | `getJwk` | none | `Map{keys:[{kty,use,alg,n,e}]}` (`@Hidden`) | internal |

`MenuController.java` — module: menu

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/auth/v2/menus/parent/{pid}` | `listMenusByParent` | path `pid:Long` (0 = top level) | `List<MenuOptionVO>` | admin-only (`menu:view` → **403 today**) |
| GET | `/auth/v2/menus/{id}` | `getMenuById` | path `id:Long` | `MenuOptionVO` | admin-only (`menu:view`) |
| GET | `/auth/v2/menus` | `listMenuTree` | none | `List<MenuOptionVO>` (2-level tree) | admin-only (`menu:view`) |
| GET | `/auth/v2/menus/me` | `listMenuTreeByUser` | none (identity from token) | `List<MenuOptionVO>` | both (`isAuthenticated()` — this one works) |
| POST | `/auth/v2/menus` | `saveMenu` | body `MenuDTO` | `R<Void>` | admin-only (`menu:add`) |
| PUT | `/auth/v2/menus/{id}` | `updateMenu` | body `MenuDTO`, path `id:Long` | `R<Void>` | admin-only (`menu:edit`) |
| DELETE | `/auth/v2/menus/{id}` | `deleteMenu` | path `id:Long` | `R<Void>` | admin-only (`menu:delete`) |
| POST | `/auth/v2/menus/role/{roleId}` | `bindRoleMenus` | path `roleId:Long`, body `List<Long>` menuIds | `R<Void>` | admin-only (`role:bind`) |
| DELETE | `/auth/v2/menus/role/{roleId}` | `deleteRoleMenus` | path `roleId:Long`, body `List<Long>` menuIds | `R<Void>` | admin-only (`role:unbind`) |

`PrivilegeController.java` — module: privilege (API path permissions)

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/auth/v2/privileges` | `listAllPrivileges` | query `PageQuery` | `PageDTO<PrivilegeDTO>` | admin-only (`privilege:view`) |
| GET | `/auth/v2/privileges/options/{menuId}` | `listAllPrivilegesOptionsByMenuId` | path `menuId:Long` | `List<PrivilegeOptionVO>` (`internal=false` only) | admin-only (`privilege:view`) |
| GET | `/auth/v2/privileges/roles/{roleId}/{menuId}` | `listPrivilegeByRoleId` | path `roleId:Long`, `menuId:Long` | `List<PrivilegeOptionVO>` (`checked` filled) | admin-only (`privilege:view`) |
| POST | `/auth/v2/privileges` | `savePrivilege` | body `PrivilegeDTO` | `PrivilegeDTO` | admin-only (`privilege:add`) |
| PUT | `/auth/v2/privileges/{id}` | `updatePrivilege` | body `PrivilegeDTO`, path `id:Long` | `PrivilegeDTO` | admin-only (`privilege:edit`) |
| DELETE | `/auth/v2/privileges/{id}` | `removePrivilegeById` | path `id:Long` | `R<Void>` | admin-only (`privilege:delete`) |
| POST | `/auth/v2/privileges/role/{roleId}` | `bindRolePrivileges` | path `roleId:Long`, body `List<Long>` privilegeIds | `R<Void>` | admin-only (`privilege:bind`) |
| DELETE | `/auth/v2/privileges/role/{roleId}` | `deleteRolePrivileges` | path `roleId:Long`, body `List<Long>` privilegeIds | `R<Void>` | admin-only (`privilege:unbind`) |

`RoleController.java` — module: role

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/auth/v2/roles/list` | `listAllRoles` | none | `List<RoleDTO>` (built-in + custom) | admin-only (`role:view`) |
| GET | `/auth/v2/roles` | `listStaffRoles` | none | `List<RoleDTO>` (`type=CUSTOM` only) | admin-only (`role:view`) |
| GET | `/auth/v2/roles/{id}` | `queryRoleById` | path `id:Long` | `RoleDTO` | admin-only (`role:view`) |
| POST | `/auth/v2/roles` | `saveRole` | body `RoleDTO` (`type` forced to CUSTOM) | `RoleDTO` (with new `id`) | admin-only (`role:add`) |
| PUT | `/auth/v2/roles/{id}` | `updateRole` | body `RoleDTO`, path `id:Long` | `R<Void>` | admin-only (`role:edit`) |
| DELETE | `/auth/v2/roles/{id}` | `deleteRole` | path `id:Long` | `R<Void>` | admin-only (`role:delete`) |

### 2.2 tj-user (`/user`) — `tj-user\src\main\java\com\tjxt\tjuser\Controller\`

`UserController.java` — module: user

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/user/v2/users` | `saveUser` | body `UserDTO` (`type` required: 1/2/3) | `R<Long>` new userId | admin-only |
| PUT | `/user/v2/users/{id}` | `updateUser` | path `id:Long` (authoritative), body `UserDTO` | `R<Void>` | admin-only |
| PUT | `/user/v2/users` | `updateCurrentUser` | body `UserFormDTO` (incl. `oldPassword`,`password`) | `R<Void>` | both (self) |
| PUT | `/user/v2/users/phone` | `updateCurrentUserPhone` | body `UpdatePhoneDTO{cellPhone}` | `R<Void>` | both (self) — **no SMS code check yet** |
| PUT | `/user/v2/users/{id}/password/default` | `resetPassword` | path `id:Long` | `R<Void>` | admin-only |
| PUT | `/user/v2/users/{id}/status/{status}` | `updateUserStatus` | path `id:Long`, `status:Integer` (0/1) | `R<Void>` | admin-only |
| GET | `/user/v2/users/me` | `me` | none | `UserDetailVO` | both (self) |
| GET | `/user/v2/users/{id}` | `queryUserById` | path `id:Long` | `UserDTO` | admin-only |
| POST | `/user/v2/users/detail/{isStaff}` | `queryUserDetail` | path `isStaff:boolean`, body `LoginFormDTO` | `LoginUserDTO` (`@Hidden`, not whitelisted) | internal |
| GET | `/user/v2/users/list` | `queryUserByIds` | query `ids:List<Long>` | `List<UserDTO>` (`@Hidden`) | internal |
| GET | `/user/v2/users/{id}/type` | `queryUserType` | path `id:Long` | `Integer` (`@Hidden`) | internal |
| GET | `/user/v2/users/ids` | `exchangeUserIdWithPhone` | query `phone:String` | `Long` (`@Hidden`) | internal |
| GET | `/user/v2/users/checkCellphone` | `checkCellPhone` | query `cellphone:String` | `Boolean` (true = free) | both (whitelisted) |
| POST | `/user/v2/users/verify-code` | `sendVerifyCode` | query `phone:String` | `R<Void>` | both (whitelisted; 5-min reuse = rate limit) |

`StudentController.java` — module: student

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/user/v2/students/page` | `queryStudentPage` | query `UserPageQuery` | `PageDTO<StudentPageVo>` | admin-only |
| POST | `/user/v2/students/register` | `registerStudent` | body `StudentFormDTO` | `R<Void>` | student-facing (whitelisted) |
| PUT | `/user/v2/students/password` | `updateMyPassword` | body `StudentFormDTO` | `R<Void>` | student-facing (whitelisted) |

`TeacherController.java` — module: teacher

| GET | `/user/v2/teachers/page` | `queryTeacherPage` | query `UserPageQuery` | `PageDTO<TeacherPageVO>` | admin-only |

`StaffController.java` — module: staff

| GET | `/user/v2/staffs/page` | `queryStaffPage` | query `UserPageQuery` | `PageDTO<StaffVO>` | admin-only |

### 2.3 tj-course (`/course`) — `tj-course\src\main\java\com\tjxt\tjcourse\Controller\`

`CourseController.java` — module: course (authoring + admin list + portal detail)

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/course/v2/courses/baseInfo/{id}` | `baseInfo` | path `id:Long`, query `see:Boolean=1` (1=view, 0=edit) | `CourseBaseInfoVO` | admin/teacher |
| POST | `/course/v2/courses/baseInfo/save` | `save` | body `CourseBaseInfoSaveDTO` | `CourseSaveVO{id}` | admin/teacher |
| GET | `/course/v2/courses/catas/{id}` | `catas` | path `id:Long`, query `see:Boolean=1`, `withPractice:Boolean=1` | `List<CataVO>` | admin/teacher |
| POST | `/course/v2/courses/catas/save/{id}/{step}` | `catasSave` | path `id:Long`, `step:Integer` (optional), body `List<CataSaveDTO>` | `R<Void>` | admin/teacher |
| POST | `/course/v2/courses/media/save/{id}` | `mediaSave` | path `id:Long`, body `List<CourseMediaDTO>` | `R<Void>` | admin/teacher |
| POST | `/course/v2/courses/subjects/save/{id}` | `saveSuject` | path `id:Long`, body `List<CataSubjectDTO>` | `R<Void>` | admin/teacher |
| GET | `/course/v2/courses/subjects/get/{id}` | `getSuject` | path `id:Long` (section/practice id) | `List<CataSimpleSubjectVO>` | admin/teacher |
| GET | `/course/v2/courses/teachers/{id}` | `teacher` | path `id:Long`, query `see:Boolean=1` | `List<CourseTeacherVO>` | admin/teacher |
| POST | `/course/v2/courses/teachers/save` | `teachersSave` | body `CourseTeacherSaveDTO` | `R<Void>` | admin/teacher |
| POST | `/course/v2/courses/upShelf` | `upShelf` | body `CourseIdDTO{id}` | `R<Void>` | admin-only (publish) |
| GET | `/course/v2/courses/checkBeforeUpShelf/{id}` | `checkBeforeUpShelf` | path `id:Long` | `R<Void>` (throws with reason) | admin-only |
| POST | `/course/v2/courses/downShelf` | `downShelf` | body `CourseIdDTO{id}` | `R<Void>` | admin-only |
| DELETE | `/course/v2/courses/delete/{id}` | `deleteById` | path `id:Long` | `R<Void>` (deletes both table + draft) | admin-only |
| GET | `/course/v2/courses/simpleInfo/list` | `getSimpleInfoList` | query `CourseSimpleInfoListDTO` | `List<CourseSimpleInfoDTO>` | internal/admin |
| GET | `/course/v2/courses/catas/index/list/{id}` | `catasIndexList` | path `id:Long` | `List<CataSimpleInfoVO>` | admin/teacher |
| GET | `/course/v2/courses/generator` | `generator` | none | `CourseCataIdVO{id}` (snowflake for a new practice) | admin/teacher |
| GET | `/course/v2/courses/page` | `queryForPage` | query `CoursePageQuery` | `PageDTO<CoursePageVO>` (draft table when `status` 1/3, else published) | admin-only |
| GET | `/course/v2/courses/checkName` | `checkNameExist` | query `id:Long` optional, `name:String` | `NameExistVO` | admin/teacher |
| GET | `/course/v2/courses/{id}/catalogs` | `queryCourseAndCatalogById` | path `id:Long` | `CourseAndSectionVO` (with per-user learning progress) | student-facing |

`CourseInfoController.java` (`/v2/course`, singular) — module: course (inter-service)

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/course/v2/course/infoByTeacherIds` | `infoByTeacherIds` | query `teacherIds:List<Long>` | `List<SubNumAndCourseNumDTO>` | internal |
| GET | `/course/v2/course/section/{id}` | `sectionInfo` | path `id:Long` (section only) | `SectionInfoDTO` | internal |
| GET | `/course/v2/course/media/useInfo` | `mediaUserInfo` | query `mediaIds:List<Long>` | `List<MediaQuoteDTO>` | internal |
| GET | `/course/v2/course/{id}/searchInfo` | `getSearchInfo` | path `id:Long` | `CourseDTO` | internal |
| GET | `/course/v2/course/{id}` | `getById` | path `id:Long`, query `withCatalogue:boolean`, `withTeachers:boolean` | `CourseFullInfoDTO` | internal (portal course detail reads it) |
| GET | `/course/v2/course/getCateNameMap` | `queryByThirdCateIds` | query `thirdCateIdList:List<Long>` | `Map<Long,String>` (`@Hidden`) | internal |
| GET | `/course/v2/course/name` | `queryCoursesIdByName` | query `name:String` | `List<Long>` | internal |

`CatalogueController.java` — module: chapter/catalogue

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/course/v2/catalogues/batchQuery/{ids}` | `batchQuery` | path `ids:List<Long>` (comma separated) | `List<CataSimpleInfoVO>` | internal/both |
| GET | `/course/v2/catalogues/querySectionInfoById/{id}` | `querySectionInfoById` | path `id:Long` | `CataSimpleInfoVO` | internal/both |

`CategoryController.java` — module: category

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/course/v2/categorys/list` | `list` | query `CategoryListDTO{status,name}` | `List<CategoryVO>` | admin-only |
| GET | `/course/v2/categorys/{id}` | `get` | path `id:Long` | `CategoryInfoVO` | admin-only |
| POST | `/course/v2/categorys/add` | `add` | body `CategoryAddDTO` | `R<Void>` | admin-only |
| DELETE | `/course/v2/categorys/{id}` | `delete` | path `id:Long` | `R<Void>` | admin-only |
| PUT | `/course/v2/categorys/disableOrEnable` | `disableOrEnable` | body `CategoryDisableOrEnableDTO` | `R<Void>` | admin-only |
| PUT | `/course/v2/categorys/update` | `updateCategory` | body `CategoryUpdateDTO` | `R<Void>` | admin-only |
| GET | `/course/v2/categorys/all` | `all` | query `admin:Boolean=0` | `List<SimpleCategoryVO>` | both |
| GET | `/course/v2/categorys/getAllOfOneLevel` | `allOfOneLevel` | none | `List<CategoryVO>` (flat) | both |

`CourseEvaluationController.java` — module: evaluation

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/course/v2/evaluations` | `saveEvaluation` | body `CourseEvaluationFormDTO` | `R<Void>` (upsert, unique per user+course) | student-facing |
| GET | `/course/v2/evaluations/page` | `queryEvaluationPage` | query `CourseEvaluationPageQuery` | `PageDTO<CourseEvaluationVO>` | both (anonymous ⇒ no name/icon) |
| GET | `/course/v2/evaluations/summary` | `queryEvaluationSummary` | query `courseId:Long` | `CourseEvaluationSummaryVO` | both |
| GET | `/course/v2/evaluations/mine` | `queryMyEvaluation` | query `courseId:Long` | `CourseEvaluationVO` (null if none) | student-facing |

### 2.4 tj-media (`/media`) — `tj-media\src\main\java\com\tjxt\tjmedia\Controller\`

`MediaController.java` — module: media

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/media/v2/medias` | `queryMediaPage` | query `MediaQuery{name,pageNo,pageSize,...}` | `PageDTO<MediaVO>` | admin-only |
| POST | `/media/v2/medias` | `saveMedia` | body `MediaUploadResultDTO` | `MediaDTO` | admin-only (after VOD upload) |
| GET | `/media/v2/medias/signature/upload` | `getUploadSignature` | none | `R<String>` upload signature | admin-only |
| GET | `/media/v2/medias/signature/play` | `getPlaySignature` | query `sectionId:Long` | `VideoPlayVO` | student-facing |
| GET | `/media/v2/medias/signature/preview` | `getPreviewSignature` | query `mediaId:Long` | `VideoPlayVO` | admin-only |
| DELETE | `/media/v2/medias/{mediaId}` | `deleteMedia` | path `mediaId:Long` | `R<Void>` | admin-only |
| DELETE | `/media/v2/medias` | `deleteMedias` | query `ids:List<Long>` | `R<Void>` | admin-only |

`FileController.java` — module: file

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/media/v2/files` | `uploadFile` | `multipart/form-data` field `file` | `FileDTO` | admin-only |
| GET | `/media/v2/files/{id}` | `getFileInfo` | path `id:Long` | `FileDTO` | both |
| DELETE | `/media/v2/files/{id}` | `deleteFileById` | path `id:Long` | `R<Void>` | admin-only |

### 2.5 tj-exam (`/exam`) — `tj-exam\src\main\java\com\tjxt\tjxeam\Controller\`

`QuestionController.java` — module: question bank

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/exam/v2/questions` | `addQuestion` | body `QuestionFormDTO` | `R<Void>` | admin/teacher |
| PUT | `/exam/v2/questions/{id}` | `updateQuestion` | path `id:Long`, body `QuestionFormDTO` | `R<Void>` | admin/teacher |
| DELETE | `/exam/v2/questions/{id}` | `deleteQuestionById` | path `id:Long` | `R<Void>` | admin/teacher |
| GET | `/exam/v2/questions/page` | `queryQuestionByPage` | query `QuestionPageQuery` | `PageDTO<QuestionPageVO>` | admin/teacher |
| GET | `/exam/v2/questions/{id}` | `queryQuestionDetailById` | path `id:Long` | `QuestionDetailVO` | admin/teacher |
| GET | `/exam/v2/questions/list` | `queryQuestionByIds` | query `ids:List<Long>` | `List<QuestionDTO>` | internal |
| GET | `/exam/v2/questions/scores` | `queryQuestionScores` | query `ids:List<Long>` | `Map<Long,Integer>` | internal |
| GET | `/exam/v2/questions/numOfTeacher` | `countSubjectNumOfTeacher` | query `ids:List<Long>` | `Map<Long,Integer>` | admin-only (teacher workload) |
| GET | `/exam/v2/questions/listOfBiz` | `queryQuestionByBizId` | query `bizId:Long` | `List<QuestionDTO>` | internal |
| GET | `/exam/v2/questions/checkName` | `checkNameValid` | query `name:String` | `Boolean` | admin/teacher |

`QuestionBizController.java` — module: question↔biz binding

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/exam/v2/question-biz/list` | `saveQuestionBizInfoBatch` | body `List<QuestionBizDTO>` | `R<Void>` | internal |
| GET | `/exam/v2/question-biz/biz/{id}` | `queryQuestionIdsByBizId` | path `id:Long` | `List<QuestionBizDTO>` | internal |
| GET | `/exam/v2/question-biz/biz/list` | `queryQuestionIdsByBizIds` | query `ids:List<Long>` | `List<QuestionBizDTO>` | internal |
| GET | `/exam/v2/question-biz/scores` | `queryQuestionScoresByBizIds` | query `ids:List<Long>` | `Map<Long,Integer>` | internal |

`ExamController.java` — module: exam/practice taking (all identity from token, no userId param)

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/exam/v2/exams` | `getExam` | body `ExamFormDTO{sectionId,type,courseId}` | `ExamVO` (no correct answers) | student-facing |
| POST | `/exam/v2/exams/details` | `submitExam` | body `ExamSubmitDTO` | `ExamResultVO` | student-facing |
| GET | `/exam/v2/exams/page` | `queryMyExamPage` | query `ExamRecordPageQuery` (paging only) | `PageDTO<ExamRecordVO>` | student-facing (**"my"** records) |
| GET | `/exam/v2/exams/details` | `queryExamRecordDetail` | query `id:Long` (exam record id) | `ExamRecordDetailVO` | student-facing |

### 2.6 tj-learning (`/learning`) — `tj-learning\src\main\java\com\tjxt\tjlearning\Controller\`

`LearningLessonController.java` — module: learning lesson/plan

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/learning/v2/lessons/page` | `queryMyLessons` | query `PageQuery` | `PageDTO<LearningLessonVO>` | student-facing (my courses) |
| GET | `/learning/v2/lessons/now` | `queryMyCurrentLesson` | none | `LearningLessonVO` | student-facing |
| GET | `/learning/v2/lessons/{courseId}` | `queryLessonByCourseId` | path `courseId:Long` | `LearningLessonVO` | student-facing |
| DELETE | `/learning/v2/lessons/{courseId}` | `deleteCourseFromLesson` | path `courseId:Long` | `R<Void>` | student-facing |
| GET | `/learning/v2/lessons/{courseId}/count` | `countLearningLessonByCourse` | path `courseId:Long` | `Integer` | both (course detail "learners") |
| GET | `/learning/v2/lessons/{courseId}/valid` | `isLessonValid` | path `courseId:Long` | `Long` (lessonId if enrolled) | student-facing |
| POST | `/learning/v2/lessons/plans` | `createLearningPlans` | body `LearningPlanDTO{courseId,freq}` | `R<Void>` | student-facing |
| GET | `/learning/v2/lessons/plans` | `queryMyPlans` | query `PageQuery` | `LearningPlanPageVO` | student-facing |

`LearningRecordController.java` — module: learning record

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/learning/v2/learning-records/course/{courseId}` | `queryLearningRecordByCourse` | path `courseId:Long` | `LearningLessonDTO` | student-facing |
| POST | `/learning/v2/learning-records` | `addLearningRecord` | body `LearningRecordFormDTO` | `R<Void>` | student-facing |

`NoteController.java` — module: note

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/learning/v2/notes` | `saveNote` | body `NoteFormDTO` | `R<Void>` | student-facing |
| POST | `/learning/v2/notes/gathers/{id}` | `gatherNote` | path `id:Long` | `R<Void>` | student-facing |
| DELETE | `/learning/v2/notes/gathers/{id}` | `removeGatherNote` | path `id:Long` | `R<Void>` | student-facing |
| PUT | `/learning/v2/notes/{id}` | `updateNote` | path `id:Long`, body `NoteFormDTO` | `R<Void>` | student-facing |
| DELETE | `/learning/v2/notes/{id}` | `removeMyNote` | path `id:Long` | `R<Void>` | student-facing |
| GET | `/learning/v2/notes/page` | `queryNotePage` | query `NotePageQuery` | `PageDTO<NoteVO>` | student-facing |

`NoteAdminController.java` (`/v2/admin/notes`) — module: note moderation

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/learning/v2/admin/notes/page` | `queryNotePageForAdmin` | query `NoteAdminPageQuery` | `PageDTO<NoteAdminVO>` | admin-only |
| GET | `/learning/v2/admin/notes/{id}` | `queryNoteDetailForAdmin` | path `id:Long` | `NoteAdminDetailVO` | admin-only |
| PUT | `/learning/v2/admin/notes/{id}/hidden/{hidden}` | `hiddenNote` | path `id:Long`, `hidden:Boolean` | `R<Void>` | admin-only |

`InteractionQuestionController.java` — module: Q&A question

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/learning/v2/questions` | `saveQuestion` | body `QuestionFormDTO` | `R<Void>` | student-facing |
| PUT | `/learning/v2/questions/{id}` | `updateQuestion` | path `id:Long`, body `QuestionFormDTO` | `R<Void>` | student-facing |
| GET | `/learning/v2/questions/page` | `queryQuestionPage` | query `QuestionPageQuery` | `PageDTO<QuestionVO>` | both |
| GET | `/learning/v2/questions/{id}` | `queryQuestionById` | path `id:Long` | `QuestionVO` | both |
| DELETE | `/learning/v2/questions/{id}` | `deleteQuestion` | path `id:Long` | `R<Void>` | student-facing (own) |

`InteractionQuestionAdminController.java` (`/v2/admin/questions`) — module: Q&A moderation

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/learning/v2/admin/questions/page` | `queryQuestionPageAdmin` | query `QuestionAdminPageQuery` | `PageDTO<QuestionAdminVO>` | admin-only |
| GET | `/learning/v2/admin/questions/{id}` | `queryQuestionByIdAdmin` | path `id:Long` | `QuestionAdminVO` | admin-only |
| PUT | `/learning/v2/admin/questions/{id}/hidden/{hidden}` | `hiddenQuestion` | path `id:Long`, `hidden:Boolean` | `R<Void>` | admin-only |

`InteractionReplyController.java` — module: Q&A reply

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/learning/v2/replies` | `saveReply` | body `ReplyDTO` | `R<Void>` | both |
| GET | `/learning/v2/replies/page` | `queryReplyPage` | query `ReplyPageQuery` | `PageDTO<ReplyVO>` | both |

`InteractionReplyAdminController.java` (`/v2/admin/replies`) — module: reply moderation

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| PUT | `/learning/v2/admin/replies/{id}/hidden/{hidden}` | `hiddenReply` | path `id:Long`, `hidden:Boolean` | `R<Void>` | admin-only |
| GET | `/learning/v2/admin/replies/page` | `queryReplyPage` | query `ReplyPageQuery` | `PageDTO<ReplyVO>` | admin-only |
| GET | `/learning/v2/admin/replies/{id}` | `queryReplyById` | path `id:Long` | `ReplyVO` | admin-only |

`PointsBoardController.java` — module: points board

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/learning/v2/boards` | `queryPointsBoardBySeason` | query `PointsBoardQuery{season,pageNo,pageSize}` | `PointsBoardVO` | student-facing |
| GET | `/learning/v2/boards/seasons/list` | `queryPointsBoardSeasons` | none | `List<PointsBoardSeasonVO>` (seasons already started) | student-facing |

`PointsRecordController.java` — module: points

| GET | `/learning/v2/points/today` | `queryMyPointsToday` | none | `List<PointsStatisticsVO>` | student-facing |

`SignRecordController.java` — module: sign-in

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/learning/v2/sign-records` | `addSignRecords` | none | `SignResultVO` | student-facing |
| GET | `/learning/v2/sign-records` | `querySignRecords` | none | `Byte[]` (this month's bitmap) | student-facing |

### 2.7 tj-remark (`/remark`) — `tj-remark\src\main\java\com\tjxt\tjremark\Controller\`

`LikedRecordController.java` — module: like

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/remark/v2/likes` | `addLikeRecord` | body `LikeRecordFormDTO{bizId,bizType,liked}` | `R<Void>` | both |
| GET | `/remark/v2/likes/list` | `isBizLiked` | query `bizIds:List<Long>` (**required**), `bizType:String` (required in practice: `QA`/`NOTE`; blank ⇒ empty set) | `Set<Long>` liked bizIds | both |

`CollectRecordController.java` — module: collect/favourite

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/remark/v2/collects` | `addCollectRecord` | body `CollectFormDTO{bizId,bizType,collected}` | `R<Void>` | student-facing |
| GET | `/remark/v2/collects/list` | `isBizCollected` | query `bizIds:List<Long>` | `Set<Long>` | student-facing |
| GET | `/remark/v2/collects/page` | `queryMyCollectPage` | query `CollectPageQuery{bizType,pageNo,pageSize}` | `PageDTO<CollectVO>` | student-facing |

### 2.8 tj-message (`/message`) — `tj-message\message-service\src\main\java\com\tjxt\messageservice\Controller\`

`NoticeTaskController.java` — module: notice task

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/message/v2/notice-tasks` | `saveNoticeTask` | body `NoticeTaskFormDTO` | `R<Long>` new id | admin-only |
| PUT | `/message/v2/notice-tasks/{id}` | `updateNoticeTask` | path `id:Long`, body `NoticeTaskFormDTO` | `R<Void>` | admin-only |
| GET | `/message/v2/notice-tasks` | `queryNoticeTasks` | query `NoticeTaskPageQuery` | `PageDTO<NoticeTaskDTO>` | admin-only |
| GET | `/message/v2/notice-tasks/{id}` | `queryNoticeTask` | path `id:Long` | `NoticeTaskDTO` | admin-only |

`NoticeTemplateController.java` — module: notice template

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/message/v2/notice-templates` | `saveNoticeTemplate` | body `NoticeTemplateFormDTO` | `R<Long>` | admin-only |
| PUT | `/message/v2/notice-templates/{id}` | `updateNoticeTemplate` | path `id:Long`, body `NoticeTemplateFormDTO` | `R<Void>` | admin-only |
| GET | `/message/v2/notice-templates` | `queryNoticeTemplates` | query `NoticeTemplatePageQuery` | `PageDTO<NoticeTemplateDTO>` | admin-only |
| GET | `/message/v2/notice-templates/{id}` | `queryNoticeTemplate` | path `id:Long` | `NoticeTemplateDTO` | admin-only |

`MessageTemplateController.java` — module: SMS template

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/message/v2/message-templates` | `saveMessageTemplate` | body `MessageTemplateFormDTO` | `R<Long>` | admin-only |
| PUT | `/message/v2/message-templates/{id}` | `updateMessageTemplate` | path `id:Long`, body `MessageTemplateFormDTO` | `R<Void>` | admin-only |
| GET | `/message/v2/message-templates` | `queryMessageTemplates` | query `MessageTemplatePageQuery` | `PageDTO<MessageTemplateDTO>` | admin-only |
| GET | `/message/v2/message-templates/{id}` | `queryMessageTemplate` | path `id:Long` | `MessageTemplateDTO` | admin-only |

`SmsThirdPlatformController.java` — module: SMS platform

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/message/v2/sms-platforms` | `saveSmsThirdPlatform` | body `SmsThirdPlatformFormDTO` | `R<Long>` | admin-only |
| PUT | `/message/v2/sms-platforms/{id}` | `updateSmsThirdPlatform` | path `id:Long`, body `SmsThirdPlatformFormDTO` | `R<Void>` | admin-only |
| GET | `/message/v2/sms-platforms` | `querySmsThirdPlatforms` | query `SmsThirdPlatformPageQuery` | `PageDTO<SmsThirdPlatformDTO>` | admin-only |
| GET | `/message/v2/sms-platforms/{id}` | `querySmsThirdPlatform` | path `id:Long` | `SmsThirdPlatformDTO` | admin-only |

`SmsController.java` — module: SMS send

| POST | `/message/v2/sms/message` | `sendMessage` | body `SmsInfoDTO{templateCode,templateParams:Map<String,String>,phones:Iterable<String>}` | `R<Void>` (async) | internal |

`UserInboxController.java` — module: message center (inbox)

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/message/v2/inboxes` | `sentMessageToUser` | body `UserInboxFormDTO{userId,content,bizId,bizType}` | `R<Long>` new message id | both (any logged-in user can DM any userId) |
| GET | `/message/v2/inboxes` | `queryUserInBoxesPage` | query `UserInboxQuery{type:Integer,read:Boolean,pageNo,pageSize}` | `PageDTO<UserInboxDTO>` (my inbox) | both |
| PUT | `/message/v2/inboxes/{id}/read` | `markRead` | path `id:Long` | `R<Void>` (403 if not mine) | both |
| PUT | `/message/v2/inboxes/read-all` | `markAllRead` | none | `R<Void>` | both |
| GET | `/message/v2/inboxes/unread-count` | `countUnread` | none | `R<Integer>` | both |

### 2.9 tj-trade (`/trade` or `/order`) — `tj-trade\src\main\java\com\tjxt\tjtrade\Controller\`

All rows below are reachable under **both** prefixes, e.g. `/trade/v2/orders/page` and `/order/v2/orders/page`.

`OrderController.java` — module: order

| Method | Path (`/trade` \| `/order`) | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/trade/v2/orders/page` | `queryMyOrderPage` | query `OrderPageQuery{status,pageNo,pageSize,...}` | `PageDTO<OrderPageVO>` | student-facing (**my** orders) |
| GET | `/trade/v2/orders/{id}` | `queryOrderById` | path `id:Long` | `OrderVO` | student-facing (mine) |
| GET | `/trade/v2/orders/{id}/status` | `queryOrderStatus` | path `id:Long` | `PlaceOrderResultVO` | student-facing (polling after pay) |
| GET | `/trade/v2/orders/prePlaceOrder` | `prePlaceOrder` | query `courseIds:List<Long>` | `OrderConfirmVO` | student-facing |
| POST | `/trade/v2/orders/placeOrder` | `placeOrder` | body `PlaceOrderDTO` | `PlaceOrderResultVO` | student-facing |
| POST | `/trade/v2/orders/freeCourse/{courseId}` | `enrolledFreeCourse` | path `courseId:Long` | `PlaceOrderResultVO` | student-facing |
| PUT | `/trade/v2/orders/{id}/cancel` | `cancelOrder` | path `id:Long` | `R<Void>` (reason = USER_CANCEL) | student-facing |
| DELETE | `/trade/v2/orders/{id}` | `deleteOrder` | path `id:Long` | `R<Void>` | student-facing |

`OrderDetailController.java` — module: sub-order (admin order console)

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/trade/v2/order-details/page` | `queryDetailForPage` | query `OrderDetailPageQuery{id,status,refundStatus,payChannel,mobile,orderStartTime,orderEndTime,pageNo,pageSize}` | `PageDTO<OrderDetailPageVO>` | **admin-only** (the only cross-user order list) |
| GET | `/trade/v2/order-details/{id}` | `queryOrdersDetailProgress` | path `id:Long` (sub-order id) | `OrderDetailAdminVO` (+`nodes` progress bar) | admin-only |
| GET | `/trade/v2/order-details/course/{id}` | `checkCourseOrderInfo` | path `id:Long` (course id) | `Boolean` | internal |
| GET | `/trade/v2/order-details/enrollNum` | `countEnrollNumOfCourse` | query `courseIdList:List<Long>` | `Map<Long,Integer>` | internal/admin |
| GET | `/trade/v2/order-details/enrollCourse` | `countEnrollCourseOfStudent` | query `studentIds:List<Long>` | `Map<Long,Integer>` | internal/admin |
| GET | `/trade/v2/order-details/purchaseInfo` | `getPurchaseInfoOfCourse` | query `courseId:Long` | `CoursePurchaseInfoDTO{enrollNum,refundNum,realPayAmount}` | admin-only (course stats) |

`CartController.java` — module: cart

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/trade/v2/carts` | `addCourse2Cart` | body `CartsAddDTO{courseId}` | `R<Void>` | student-facing |
| GET | `/trade/v2/carts` | `getMyCarts` | none | `List<CartVO>` | student-facing |
| DELETE | `/trade/v2/carts/{id}` | `deleteCartById` | path `id:Long` | `R<Void>` | student-facing |
| DELETE | `/trade/v2/carts` | `deleteCartByIds` | query `ids:List<Long>` | `R<Void>` | student-facing |

`RefundApplyController.java` — module: refund

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/trade/v2/refund-apply` | `applyRefund` | body `RefundFormDTO{orderDetailId,refundReason,questionDesc}` | `R<Void>` | student-facing |
| PUT | `/trade/v2/refund-apply/approval` | `approveRefundApply` | body `ApproveFormDTO{id,approveType,approveOpinion,remark}` | `R<Void>` | **admin-only** (approve/reject) |
| PUT | `/trade/v2/refund-apply/cancel` | `cancelRefundApply` | body `RefundCancelDTO{id,orderDetailId}` | `R<Void>` | student-facing |
| GET | `/trade/v2/refund-apply/page` | `queryRefundApplyByPage` | query `RefundApplyPageQuery` | `PageDTO<RefundApplyPageVO>` | admin-only |
| GET | `/trade/v2/refund-apply/{id}` | `queryRefundDetailById` | path `id:Long` | `RefundApplyVO` | admin-only |
| GET | `/trade/v2/refund-apply/detail/{id}` | `queryRefundDetailByDetailId` | path `id:Long` (sub-order id) | `RefundApplyVO` | both |
| GET | `/trade/v2/refund-apply/next` | `nextRefundApplyToApprove` | none | `RefundApplyVO` (next pending; may be null) | admin-only |

`PayController.java` — module: payment (trade-side)

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/trade/v2/pay/order` | `applyPayOrder` | body `PayApplyFormDTO{orderId,payChannelCode}` | `R<String>` pay QR url | student-facing |
| GET | `/trade/v2/pay/channels` | `queryPayChannels` | none | `List<PayChannelVO>` | student-facing |

### 2.10 tj-pay (`/pay`) — `tj-pay\pay-service\src\main\java\com\tjxt\payservice\Controller\`

`PayOrderController.java` — module: pay order

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/pay/v2/pay-orders` | `applyPayOrder` | body `PayApplyFormDTO` | `R<String>` pay url | student-facing/internal |
| GET | `/pay/v2/pay-orders/{bizOrderId}/status` | `queryPayResult` | path `bizOrderId:Long` | `PayResultDTO` | both (order status polling) |

`RefundOrderController.java` — module: refund order

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/pay/v2/refund-orders` | `applyRefund` | body `RefundApplyFormDTO` | `RefundResultDTO` | internal (trade/refund flow) |
| GET | `/pay/v2/refund-orders/{bizRefundOrderId}/status` | `queryRefundResult` | path `bizRefundOrderId:Long` | `RefundResultDTO` (null when unknown) | internal/both |

`PayChannelController.java` — module: pay channel config

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/pay/v2/pay-channels/list` | `listAllPayChannels` | none | `List<PayChannelDTO>` | admin-only |
| POST | `/pay/v2/pay-channels` | `addPayChannel` | body `PayChannelDTO` | `R<Long>` | admin-only |
| PUT | `/pay/v2/pay-channels/{id}` | `updatePayChannel` | path `id:Long` (authoritative), body `PayChannelDTO` | `R<Void>` | admin-only |

`NotifyController.java` — module: channel callback

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/pay/notify/alipay` **and** `/pay/v2/notify/alipay` | `handleAliPayNotify` | form `MultiValueMap<String,String>` | plain text `success` | channel-callback (whitelisted, `@Hidden`, gateway does **not** mark it as gateway request so no `R` wrapping) |
| POST | `/pay/notify/wxpay` **and** `/pay/v2/notify/wxpay` | `handleWxPayNotify` | raw XML body | WeChat V2 XML reply | channel-callback |
| POST | `/pay/notify/refund/wxpay` **and** `/pay/v2/notify/refund/wxpay` | `handleWxPayRefundNotify` | raw XML body | WeChat V2 XML reply | channel-callback |

(Channel codes come from `PayConstants.ALI_CHANNEL_CODE` / `WX_CHANNEL_CODE`; exact literal values are in
`tj-pay\pay-domain\...\Constants\PayConstants.java`, not reproduced here.)

### 2.11 tj-promotion (`/promotion`) — `tj-promotion\src\main\java\com\tjxt\tjpromotion\Controller\`

`CouponController.java` — module: coupon definition (admin)

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/promotion/v2/coupons` | `saveCoupon` | body `CouponFormDTO` | `R<Void>` | admin-only |
| GET | `/promotion/v2/coupons/page` | `queryCouponByPage` | query `CouponQuery{type,status,name,pageNo,pageSize}` | `PageDTO<CouponPageVO>` | admin-only |
| GET | `/promotion/v2/coupons/{id}` | `queryCouponById` | path `id:Long` | `CouponDetailVO` | admin-only |
| PUT | `/promotion/v2/coupons/{id}/issue` | `beginIssue` | path `id:Long`, body `CouponIssueFormDTO` | `R<Void>` (start issuing) | admin-only |
| PUT | `/promotion/v2/coupons/{id}/pause` | `pauseIssue` | path `id:Long` | `R<Void>` | admin-only |
| GET | `/promotion/v2/coupons/list` | `queryIssuingCoupons` | none | `List<CouponVO>` | student-facing |
| DELETE | `/promotion/v2/coupons/{id}` | `deleteById` | path `id:Long` | `R<Void>` | admin-only |

`UserCouponController.java` — module: user coupon (claim/use)

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/promotion/v2/user-coupons/{couponId}/receive` | `receiveCoupon` | path `couponId:Long` | `R<Void>` | student-facing |
| POST | `/promotion/v2/user-coupons/{code}/exchange` | `exchangeCoupon` | path `code:String` | `R<Void>` | student-facing |
| GET | `/promotion/v2/user-coupons/page` | `queryMyCouponPage` | query `UserCouponQuery{status,pageNo,pageSize}` | `PageDTO<CouponVO>` | student-facing |
| POST | `/promotion/v2/user-coupons/available` | `findDiscountSolution` | body `List<OrderCourseDTO{id,cateId,price}>` | `List<CouponDiscountDTO>` | student-facing (order confirm) |
| POST | `/promotion/v2/user-coupons/discount` | `queryDiscountDetailByOrder` | body `OrderCouponDTO{userCouponIds,courseList}` | `CouponDiscountDTO` | student-facing |
| PUT | `/promotion/v2/user-coupons/use` | `writeOffCoupon` | query `couponIds:List<Long>` | `R<Void>` | internal (order paid) |
| PUT | `/promotion/v2/user-coupons/refund` | `refundCoupon` | query `couponIds:List<Long>` | `R<Void>` | internal (order refunded) |
| GET | `/promotion/v2/user-coupons/rules` | `queryDiscountRules` | query `couponIds:List<Long>` | `List<String>` | internal |

`ExchangeCodeController.java` — module: exchange code

| GET | `/promotion/v2/codes/page` | `queryCodePage` | query `CodeQuery{couponId,status,pageNo,pageSize}` | `PageDTO<ExchangeCodeVO>` | admin-only (codes are generated by `/{id}/issue`; no create/export endpoint) |

Status: `ExchangeCodeVO.id` is `Integer` (not `Long`) — the only exception to the id rules in §4.

### 2.12 tj-search (`/search`) — `tj-search\src\main\java\com\tjxt\tjsearch\Controller\`

`CourseController.java` — module: search

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/search/v2/courses/portal` | `queryCoursesForPortal` | query `CoursePageQuery{keyword,categoryIdLv1/Lv2/Lv3,free,status,type,beginTime,endTime,pageNo,pageSize}` | `PageDTO<CourseVO>` (keyword highlight) | student-facing |
| GET | `/search/v2/courses/name` | `queryCoursesIdByName` | query `keyword:String` | `List<Long>` (`@Hidden`) | internal |
| POST | `/search/v2/courses/up` | `handleCoursesUp` | query `courseIds:List<Long>` | `R<Void>` (index repair) | internal/admin |
| POST | `/search/v2/courses/down` | `handleCoursesDown` | query `courseIds:List<Long>` | `R<Void>` (index repair) | internal/admin |

`InterestsController.java` — module: interests

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| POST | `/search/v2/interests` | `saveMyInterests` | query `interestedIds:List<Long>` (2nd-level category ids) | `R<Void>` | student-facing |
| GET | `/search/v2/interests` | `queryMyInterests` | none | `List<CategoryBasicDTO>` | student-facing |
| GET | `/search/v2/interests/{id}/courses` | `queryCourseByCateId` | path `id:Long` (2nd-level category id) | `List<CourseVO>` (top 10) | student-facing |

`RecommendController.java` — module: recommend

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/search/v2/recommend/best` | `queryBestTopN` | none | `List<CourseVO>` (by sales desc) | student-facing |
| GET | `/search/v2/recommend/new` | `queryNewTopN` | none | `List<CourseVO>` (by publish time desc) | student-facing |
| GET | `/search/v2/recommend/free` | `queryFreeTopN` | none | `List<CourseVO>` (free only, by sales desc) | student-facing |

### 2.13 tj-data (`/data`) — `tj-data\src\main\java\com\tjxt\tjdata\Controller\`

`TodayDataController.java` — module: dashboard / today

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/data/v2/data/today` | `get` | none | `TodayDataVO{visits:Double,orderAmount:Double,orderNum:Integer,stuNewNum:Integer}` | admin-only |
| PUT | `/data/v2/data/today/set` | `set` | body `TodayDataDTO{version,visits,orderAmount,orderNum,stuNewNum}` | `R<Void>` | internal (data writer) |

`BoardController.java` — module: dashboard / trend board

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/data/v2/data/board` | `boardData` | query `types:List<Integer>` (1 访问量, 2 订单金额, 3 订单笔数, 4 新增学员, 5 客单价, 6 学员总数, 7 日活用户, 8 访客数, 9 购买量) | `EchartsVO{xAxis:[AxisVO(type=category,data=last-15-days)],yAxis:[AxisVO per type],series:[SerierVO(name="访问量 (次)",type=bar/line,data,max,min)]}` | admin-only |
| PUT | `/data/v2/data/board/set` | `setiBoardData` | body `BoardDataSetDTO{version,type,data:List<Double>}` | `R<Void>` | internal (data writer) |

`Top10Controller.java` — module: dashboard / top10

| Method | Path | Method name | Request | Response | Audience |
| --- | --- | --- | --- | --- | --- |
| GET | `/data/v2/data/top10` | `getTop10Data` | none | `Top10DataVO{hot:List<CourseInfo>(by newStuNum desc, ≤10),hotSales:List<CourseInfo>(by orderAmount desc, ≤10)}`, `CourseInfo{category,name,newStuNum,orderAmount}` | admin-only |
| PUT | `/data/v2/data/top10/set` | `setTop10Data` | body `Top10DataSetDTO{version,data:[{category,name,newStuNum,orderAmount}]}` | `R<Void>` | internal (data writer) |

---

## 3. Login / auth flow

Sources: `tj-auth\...\Controller\AccountController.java`, `...\Service\Impl\AccountServiceImpl.java`,
`...\Constants\AuthConstants.java`, `tj-common\...\Constants\AuthConstants.java`,
`tj-common\...\Utils\CookieBuilder.java`, `docker\nacos\auth-service.yaml`.

1. **Token issuing endpoint** — `POST /auth/v2/accounts/admin/login` (admin) or `POST /auth/v2/accounts/login` (portal).
   Both take `LoginFormDTO{type:Integer (1 password / 2 SMS code), username:String, cellPhone:String, password:String, rememberMe:Boolean=false}`
   and go through `AccountServiceImpl.login(dto, isStaff)`: gRPC → user-service verifies credentials, returns
   `LoginUserDTO{userId,type,roleId,roleName}`.
   * `isStaff=true` (admin login) also gates staff-only accounts (the `isStaff` flag is passed to user-service).
2. **Returned body** — a bare **access-token string**, not a JSON user object. Through the gateway it arrives as
   `{"code":200,"msg":"OK","data":"<jwt>","requestId":"..."}`. Follow up with `GET /user/v2/users/me` (`UserDetailVO`)
   for profile/menus (`GET /auth/v2/menus/me`).
3. **Refresh cookie** — `AccountServiceImpl.generateToken` writes ONE cookie, HttpOnly, path defaults:
   * name `refresh` when `roleId == 2` (hard-coded student role id), otherwise `admin-refresh`;
   * `maxAge = rememberMeTtl (7d)` when `rememberMe=true`, else `-1` (session cookie);
   * value = refresh JWT, URL-encoded by `CookieBuilder` (`URLEncoder.encode`), and decoded by
     `AccountController` on refresh (`UriEncoder.decode`) — send it back verbatim, do not re-encode.
   * Refresh: `GET /auth/v2/accounts/refresh` (cookie `refresh`) / `GET /auth/v2/accounts/admin/refresh` (cookie `admin-refresh`)
     → new access token in body + rotated refresh cookie. Refresh tokens carry `tokenType=refresh` and cannot be used as access tokens.
   * Logout: `POST /auth/v2/accounts/logout` — deletes the Redis JTI and expires both cookies.
   * Note: because the student/admin cookie choice is `roleId==2`, an admin whose role id happens to be 2, or a
     student logging in through the admin endpoint, will get the "wrong" cookie name — see §6.
4. **TTL / algorithm** — access `30m`, refresh `7d`, remember-me `7d` (`auth-service.yaml`); RS256 signed with
   `classpath:keys/private_key.pem`, issuer `tj-auth`, verified by the gateway via `GET /auth/v2/jwks` (refresh 10m,
   or a local `public-key-path`).
5. **Verify code / captcha** — there is **no image captcha** anywhere in the repo. Only SMS codes:
   `POST /user/v2/users/verify-code?phone=138...` (whitelisted, reuses the code for its 5-minute TTL as rate limiting).
6. **Registration** — `POST /user/v2/students/register` body `StudentFormDTO{cellPhone,password,code}` (whitelisted).
   **Password reset** — `PUT /user/v2/students/password` body `StudentFormDTO` (whitelisted).
   Phone availability check — `GET /user/v2/users/checkCellphone?cellphone=` (whitelisted).
7. Every subsequent call must send `authorization: <accessToken>` (bare token fine). Cookies must be sent
   (`withCredentials: true`) if you want refresh to work; CORS allows credentials.

---

## 4. Long / snowflake id serialization contract

Sources: `tj-common\...\Autoconfigure\Mvc\Fastjson2Config.java`, `...\Utils\DateUtils.java`,
`...\Autoconfigure\Mq\Fastjson2MessageConverter.java`.

* The single JSON converter is `FastJsonHttpMessageConverter` configured with
  `config.setWriterFeatures(JSONWriter.Feature.BrowserCompatible)` — `WriteLongAsString` has been **removed** (comment in the class explains why).
* Effective behaviour (verified in the class javadoc by measurement on fastjson2 2.0.65):
  * Long values **above `2^53-1` (9007199254740991) → serialized as JSON strings**. Project snowflake ids are ≈1.9e18,
    so **every entity id (course/section/question/order/userId), and `Long` totals such as `PageDTO.total` when large,
    arrive as `"1561895814668771330"`.**
  * Small Long/Integer values (e.g. `type`, `pages`, small `total`) → plain JSON numbers.
* Frontend rule: treat `id`, `*Id`, `orderId`, `courseId`, `userId`, `mediaId`, `payOrderNo`, `refundOrderNo` as
  **`string | number`**; compare/normalise with `String(a) === String(b)` and always echo the id back unchanged.
  Do **not** `Number(id)` — it silently rounds (§ javadoc "取舍").
* Exceptions found: `ExchangeCodeVO.id` is `Integer`; `PointsBoardSeasonVO.id` is `Integer`; `IdAndNumDTO`/`CouponScopeVO` ids are `Long` (string when large).
* A field-level override is possible via `@JSONField(serializeFeatures = JSONWriter.Feature.WriteLongAsString)`; no field in the repo uses it for the reverse direction.
* MQ path (`Fastjson2MessageConverter`) uses plain fastjson2 defaults (Long stays a number) — irrelevant for HTTP but do not copy that assumption into the REST layer.
* Dates are `yyyy-MM-dd HH:mm:ss` strings with TZ UTC+8.

---

## 5. Dashboard / statistics data available to an admin console

### 5.1 What exists (tj-data, route `/data`)

| Screen need | Endpoint | Reality |
| --- | --- | --- |
| Today KPIs (visits / order amount / order count / new students) | `GET /data/v2/data/today` | Reads Redis key `DATA:TODAY:<v>`; returns an **empty VO (all null/0)** when nothing was written. No date parameter. |
| 15-day trend chart (ECharts-ready) | `GET /data/v2/data/board?types=1,2,3` | Reads Redis hash `DATA:BORAD:<v>`; x-axis is always "last 15 days" (`AxisVO.last15Day()`); metric names/units come from `DataTypeEnum` (9 types). |
| Top-10 hot / top-10 best-selling courses | `GET /data/v2/data/top10` | Reads Redis key `DATA:TOP10:<v>`; sorts the stored list by `newStuNum` (hot) and `orderAmount` (hotSales), each limited to 10. `CourseInfo{category,name,newStuNum,orderAmount}` — no courseId, so **rows cannot link to a course page**. |

Writers: `PUT /data/v2/data/{today,board,top10}/set`. `IBoardServiceImpl`, `ITodayDataServiceImpl`,
`ITop10ServiceImpl` contain **no DB access, no mapper, no Feign/gRPC call and no `@Scheduled` job** — `tj-data` is a pure
Redis read/write façade. Grepping the whole repo for `DATA:TOP10` / `DATA:TODAY` / `DATA:BORAD` shows the only writers are
those three setters, so today's numbers depend on an **external job that does not exist in this repository**
(the legacy project fed these keys from a statistics/canal pipeline; `docker/canal-adapter/application.yaml` only syncs
`tj_course` → ES).
Version quirk: readers always use `DataUtils.getVersion(1)` = `dayOfMonth % 1` = **0**, i.e. keys are `DATA:TODAY:0`,
`DATA:TOP10:0`, `DATA:BORAD:0`; the `version` field accepted by the setters is ignored on read — write with `version: 0`.

### 5.2 Real counts available from business endpoints / tables

| Admin widget | Best available source |
| --- | --- |
| Course counts by status (total / on-sale / off-shelf / pending) | No endpoint. `CourseStatisticsVO{totalNum,onSaleNum,offShelfNum,noSaleNum,finishedNum,recordNum,liveNum}` exists in `tj-course\Model\Vo\` but **nothing returns it**. Workaround: `GET /course/v2/courses/page?status=1|2|3|4&pageSize=1` and read `PageDTO.total`. |
| Per-course perform. (enroll/refund/real pay) | `GET /trade/v2/order-details/purchaseInfo?courseId=` → `CoursePurchaseInfoDTO{enrollNum,refundNum,realPayAmount}`; also on `CourseBaseInfoVO{enrollNum,studyNum,refundNum,realPayAmount}` via `/course/v2/courses/baseInfo/{id}`. |
| Course learn/study counts | `GET /learning/v2/lessons/{courseId}/count` → `Integer` learners. |
| Teacher workload (courses + questions) | `GET /course/v2/course/infoByTeacherIds?teacherIds=1,2` and `GET /exam/v2/questions/numOfTeacher?ids=1,2`. |
| Students per course (counts) | `GET /trade/v2/order-details/enrollNum?courseIdList=...`, `GET /trade/v2/order-details/enrollCourse?studentIds=...`. |
| Course evaluation summary (avg/total/good-rate) | `GET /course/v2/evaluations/summary?courseId=`. |
| Coupon throughput (issued/used/total) | `GET /promotion/v2/coupons/page` → `CouponPageVO{issueNum,usedNum,totalNum,status}`. |
| Order/refund backlog | `GET /trade/v2/order-details/page?status=&refundStatus=` and `GET /trade/v2/refund-apply/page?refundStatus=1` (+ `/refund-apply/next`). |
| Student roster / per-student course count | `GET /user/v2/students/page` → `StudentPageVo.courseAmount`. |
| Unread messages (per user only) | `GET /message/v2/inboxes/unread-count` (current user). |

### 5.3 What has no data source

No revenue/time-series aggregation over the real tables (no SQL `GROUP BY` endpoint anywhere), no date-range
statistics, no funnel/retention, no per-course trend, no export. Table-level sources that exist in `db\schema.sql`
if a query layer is added later: `order`/`order_detail`/`refund_apply` (L2390/2432/2484),
`course`/`course_draft` (L683/1108), `learning_lesson`/`learning_record` (L2735/2753),
`coupon`/`user_coupon` (L2834/2889), `user`/`user_detail` (L2541/2599), `login_record` (L34),
`exam_record` (L1756), `likes`/`collect_record` (L2908/2922).

---

## 6. Gaps — admin features with no usable backend endpoint

Each item states what exists and what does not (all verified in the files cited above).

1. **Menu / role / privilege management is unreachable (403).**
   `MenuController`, `PrivilegeController`, `RoleController` exist and are complete, but all of them
   (except `GET /auth/v2/menus/me`) require `hasAuthority('menu:*'|'privilege:*'|'role:*')`, and the only authorities
   ever granted in this codebase are `ROLE_*` (`tj-common\...\Utils\RoleUtils.java` is the single mapping point used by
   gateway, auth and SDK). The admin UI will get HTTP 403 on every one of them. Either grant those authorities or
   relax the annotations; do not silently hide the screens without telling the backend team.
2. **Account ↔ role binding has no endpoint.** Table `account_role` and `IAccountRoleService` exist, but no controller
   exposes binding. Role assignment for staff is only possible indirectly via `PUT /user/v2/users/{id}` with `roleId` in `UserDTO`.
3. **Course approval / audit workflow: none.** Only `upShelf` / `downShelf` / `checkBeforeUpShelf` (+ `DELETE delete/{id}`).
   There is no approve/reject, no reviewer, no approval opinion field, no "pending review" queue, no version history.
4. **Course status statistics: no endpoint.** `CourseStatisticsVO` is dead code (see §5.2).
5. **No cross-user learning-progress listing.** `tj-learning` only exposes "my" data
   (`/v2/lessons/page`, `/v2/lessons/now`, `/v2/learning-records/course/{courseId}`). There is no admin endpoint to list a
   student's courses/progress or all students' progress for a course.
6. **Exam side: no paper/exam definition CRUD and no cross-user records.** `tj-exam` has question-bank CRUD and
   student-side exam taking (`/v2/exams*` are all "my" records; identity comes from the token, no `userId` parameter).
   There is no endpoint to list exam records per course/student, no question import/batch upload, no exam approval.
7. **Public notices: no CRUD.** Table `public_notice` + `IPublicNoticeService` exist and are used only internally by
   `UserInboxServiceImpl`/`NoticeTaskServiceImpl`. No controller to create/list/edit a notice; `notice_task` has no
   "send now"/publish-now endpoint (only `pushTime` scheduling, executed outside this repo).
8. **Coupons: no targeted grant to specified users.** `PUT /promotion/v2/coupons/{id}/issue` only starts issuing;
   users must self-claim (`/promotion/v2/user-coupons/{couponId}/receive`) or redeem an exchange code.
   No endpoint to create/export exchange codes (only paginated read `/promotion/v2/codes/page`) and no per-user grant.
9. **Orders: no order-level admin list.** Only sub-order rows via `/trade/v2/order-details/page`
   (`OrderDetailPageVO`); `OrderController /v2/orders/page` is strictly "my orders". Order headers, order-level totals and
   the paid/closed aggregates therefore have to be reconstructed from the sub-order view.
10. **Refunds: approval exists, execution/recovery does not.** There is no admin endpoint to retry a failed refund,
    force a refund to succeed, or re-query the channel; `PUT /trade/v2/refund-apply/approval` is the only state-moving call.
    The raw channel call `POST /pay/v2/refund-orders` exists but expects `{bizOrderNo,bizRefundOrderNo,refundAmount}` and is
    intended for internal callers.
11. **No user-facing-role enforcement on admin endpoints** (see §1.4): student accounts can call course authoring,
    user creation, coupon issuing, refund approval, order-detail listing. The admin frontend must gate by role itself.
12. **Refresh-cookie asymmetry.** `AccountServiceImpl.generateToken` chooses cookie `refresh` vs `admin-refresh` from a
    hard-coded `roleId == 2`, while the refresh endpoints are fixed per cookie name. An admin login with a non-student role
    works (`admin-refresh`), but any account whose `roleId == 2` logs in on the admin console gets `refresh`, and
    `GET /auth/v2/accounts/admin/refresh` will then always answer 400 "登录超时". Read the cookie name the server actually set.
13. **No image captcha**; only the SMS verify-code endpoint. No login rate limiting beyond the 5-minute code reuse.
14. **SMS/notification observability: none.** No endpoint to list send logs / delivery results / retry failures
    (`user_inbox`, `notice_task_target`, `public_notice` tables exist; `UserInboxController` is per-user only).
15. **Points, sign-in and seasons: read-only for the student.** `points_board`, `points_board_season`, `points_record`
    have no admin CRUD (no season creation, no points adjustment, no leaderboard snapshot job endpoint; note the remark
    service's `LikedTimesCheckJob` is a PowerJob processor, not an HTTP endpoint).
16. **Teacher/finance/settlement, exports, operation logs: absent.** No settlement/commission endpoints, no Excel/CSV
    export, no admin operation-log query, no banner/portal configuration endpoints (the portal's home feed is
    `/search/v2/recommend/{best|new|free}` with hard-coded TopN).
17. **Prefix exceptions:** all 56 `@RestController` classes under `TJ_Project_Api` declare a `/v2/...` base path
    **except** `NotifyController` (`/notify` and `/v2/notify`). Verified by grepping every `@RestController` +
    `@RequestMapping` in the repo.
18. **Stale whitelist entries:** `/auth/v2/key` (gateway) and `/v2/key/ecdsa/**`, `/v2/key/sha3/hash` (auth service)
    whitelist endpoints that do not exist — there is no `KeyController` in `TJ_Project_Api`.
