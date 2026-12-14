# TJ_Project_Api —— HTTP API 接口清单（供管理端前端使用）

本文档为 2026-10-12 对 `TJ_Project_Api\` 的只读盘点结果。下文所有路径均直接读取自表格上方标注的 Controller 文件，并依据 `TJ_Project_Api\docker\nacos\gateway-service.yaml` 中的网关路由规则（`StripPrefix=1`）转换为**对外可见**的完整路径。本文档中不存在任何推测路径。

范围说明：仅列出对外暴露 HTTP Controller 的微服务；`tj-common`、`tj-microservice-sdk` 和 `tj-gateway` 不暴露业务接口（网关自身仅提供 `/actuator/**` 与 `/doc.html` Knife4j 文档聚合接口）。

---

## 1. 网关基础事实

来源：`TJ_Project_Api\docker\nacos\gateway-service.yaml`、`TJ_Project_Api\tj-gateway\src\main\resources\application.yaml`、
`TJ_Project_Api\tj-gateway\src\main\java\com\tjxt\tjgateway\Filter\{JwtAuthenticationFilter,RequestIdRelayFilter}.java`、
`TJ_Project_Api\docs\authentication.md`。

| 项目 | 说明 |
| --- | --- |
| 网关端口 / 基础地址 | `10010` → `http://127.0.0.1:10010` |
| 路由断言 | 每条路由配置 `Path=/<prefix>/**`；`default-filters: StripPrefix=1` 在转发前**精确移除第一段**路径前缀 |
| URL 结构 | `http://127.0.0.1:10010/<route-prefix>/v2/<controller-path>`；其中 `/v2` 属于各服务 Controller（`@RequestMapping("/v2/...")`），`<route-prefix>` 属于网关 |
| 路由 ID ≠ 前缀 ≠ 服务名 | 例如路由 `id: order` 与路由 `id: trade` 均指向 `lb://trade-service`；前缀是 URL 契约，服务名是 Nacos 注册名 |
| 服务发现 | Nacos `127.0.0.1:8848`（`lb://<spring.application.name>`），分组 `DEFAULT_GROUP`，命名空间 `public` |
| 内部来源标记 | 网关会无条件写入 `x-request-from: gateway` 及全新的 `requestId` 请求头；支付回调（`/pay/notify/**`、`/pay/v2/notify/**`）被刻意排除，**不加**此标记 |
| `user-info` 请求头 | 网关会剥离客户端传入的 `user-info`，并注入 `Base64(JSON(LoginUserDTO))`；下游服务（SDK 的 `UserContextFilter`）将其解析为 `SecurityContext` + `UserContext`。**直连微服务端口时不携带 `user-info`，将被视为匿名请求** |
| 跨域（CORS） | 针对 `[/**]` 启用 `globalcors`：`allowed-origin-patterns: ['*']`，`allowed-methods: GET,POST,DELETE,PUT,OPTIONS`，`allowed-headers: '*'`，`allow-credentials: true`，`max-age: 360000` |
| `Authorization` 请求头 | 请求头名称为 `authorization`。网关支持**裸令牌或 `Bearer <token>`** 两种形式（`AuthConstants.BEARER_PREFIX = "Bearer "`，忽略大小写匹配后做 trim 处理） |
| 401 语义 | 访问非白名单路径时缺少令牌或令牌无效 → 返回 HTTP 401 及 JSON `R{code,msg}`；业务码：`40101` 令牌过期、`40102` 令牌无效、`40100` 认证服务（JWKS）不可用、`403` 无权限 |
| 白名单（`tj.auth.exclude-path`） | 见下表。路径均按**网关侧视角**编写（包含网关前缀） |

### 1.1 路由前缀与端口

| 服务 | Nacos 服务名 | 直连端口 | 网关前缀 | Controller 基础路径 |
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
| tj-trade | `trade-service` | 10020 | **`/order` 与 `/trade`**（两条路由指向同一服务） | `/v2/orders`, `/v2/order-details`, `/v2/carts`, `/v2/refund-apply`, `/v2/pay` |
| tj-search | `search-service` | 10021 | `/search` | `/v2/courses`, `/v2/interests`, `/v2/recommend` |
| tj-remark | `remark-service` | 10022 | `/remark` | `/v2/likes`, `/v2/collects` |
| tj-promotion | `promotion-service` | 10023 | `/promotion` | `/v2/coupons`, `/v2/user-coupons`, `/v2/codes` |

迁移说明：旧版管理端（`tj-admin\src\api\*.js`）使用的是**旧前缀** `/as /us /cs /ts /ps /prs /ds /es`。
新网关改用 `/auth /user /course /trade|order /pay /promotion /data /exam`。其余 URL 尾部结构（是否带 `/v2/...` 之外）基本保持一致。

### 1.2 网关白名单（无需令牌）—— 原样摘自 `gateway-service.yaml`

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

说明：
* 白名单条目同时支持 `/path` 与 `METHOD:/path` 两种写法。
* `/auth/v2/key` 以及认证服务自身的白名单条目 `/v2/key/ecdsa/**`、`/v2/key/sha3/hash` 均已**过时失效**：`TJ_Project_Api\tj-auth` 下并不存在任何 `KeyController`（只有 `JwkController`）。
* `/user/v2/users/detail/{isStaff}` 被**刻意排除**在白名单外（属于遗留的 HTTP 登录查询接口，已标记 `@Hidden`）。
* `/pay/notify/**` 与 `/pay/v2/notify/**` 加入白名单，用于接收第三方支付渠道的异步回调 POST 请求。

### 1.3 响应包装结构（关键）

来源：`tj-common\...\Autoconfigure\Mvc\Advice\WrapperResponseBodyAdvice.java`、
`...\Converter\WrapperResponseMessageConverter.java`、`tj-common\...\Utils\WebUtils.java#isGatewayRequest`。

* 当且仅当请求包含 `x-request-from: gateway` 请求头（由 `RequestIdRelayFilter` 注入）时，判定该请求“来自网关”。
* 对来自网关的请求，所有返回值尚未是 `R` 类型的 Controller 接口都会被自动包装为：
  `R<T>{ code:int(=200 ok), msg:String("OK"), data:T, requestId:String }`；`void`/`null` → `R.ok()`（`data=null`）。
* 返回 `String` 的接口（如登录访问令牌、上传签名）会由 `WrapperResponseMessageConverter` 序列化为 `R.data` 中的 JSON 字符串，**而非**纯文本。
* 直连微服务端口（无 `x-request-from`）会返回**裸响应体**，不做 `R` 包装——仅建议用于本地调试。
* 日期时间格式：fastjson2 全局日期格式为 `yyyy-MM-dd HH:mm:ss`（`DateUtils.DEFAULT_DATE_TIME_FORMAT`），JVM 时区固定为 UTC+8。

### 1.4 鉴权现状核查（已验证，影响所有“管理端”页面）

* 方法级 `@PreAuthorize` 注解**仅存在于 tj-auth**（`MenuController`、`PrivilegeController`、`RoleController`），使用的权限标识为 `menu:view|add|edit|delete`、`privilege:*`、`role:view|add|edit|delete|bind|unbind`。
* 当前系统中实际授予的权限标识只有 `ROLE_*`：`RoleUtils.resolve(type, roleName)` →
  `ROLE_STAFF|ROLE_STUDENT|ROLE_TEACHER` + `ROLE_<ROLENAME>`，这是网关、认证服务和 SDK 共用的唯一权限映射入口（`tj-common\...\Utils\RoleUtils.java`）。**没有任何逻辑授予 `menu:view` 这类细粒度权限标识**，因此这 20 个认证管理接口目前均无法通过 `hasAuthority(...)` 校验 → 调用时均会返回 HTTP 403。
* 其余微服务完全没有角色注解拦截：业务接口仅校验“已登录”以及运行时 Redis 权限表（`auth:privileges`，由 `PrivilegeController` 维护；未匹配的路径仅要求已登录）。
* 初始化脚本（`db\schema.sql` L202-215、L278-295）中的权限数据仍使用**未加 `/v2` 的旧路径**（`/courses/page`、`/staffs`、`/users/{id}/password/default` 等），无法匹配新的 `/v2/...` 路径，因此**路径级角色鉴权实际上并未生效**。已登录的学员账号可以直接调用 `/course/v2/courses/page`、`/trade/v2/order-details/page`、`/course/v2/courses/upShelf`、`/promotion/v2/coupons/{id}/issue` 等管理端接口。管理端前端必须在客户端自行隐藏/限制管理功能，后端不会对此进行强制拦截。

---

## 2. 接口明细清单

### 2.0 类型字典（字段名与 Java 类型，原样摘录）

通用包装类型：
* `PageQuery{ pageNo:Integer=1, pageSize:Integer=20, isAsc:Boolean=true, sortBy:String }` —— 除非另有说明，所有 `*PageQuery` 均继承自此类。
* `PageDTO<T>{ total:Long, pages:Long, list:List<T> }`。
* `R<T>{ code:int, msg:String, data:T, requestId:String }`。
* `BaseDTO{ creater:Long, updater:Long, createTime:LocalDateTime, updateTime:LocalDateTime }`（消息模块各 DTO 继承此类）。

tj-auth（`tj-auth\...\Model\`）：`MenuDTO{id:Long,parentId:Long,label:String,path:String,icon:String,priority:Integer}`,
`PrivilegeDTO{id:Long,menuId:Long,intro:String,method:String,uri:String,internal:Boolean}`,
`PrivilegeRoleDTO{id:Long,antPath:String,internal:Boolean,roles:Set<Long>}`,
`LoginRecordVO{userId:Long,loginTime:LocalDateTime,logoutTime:LocalDateTime,loginDate:LocalDate,duration:Long,ipv4:String}`,
`MenuOptionVO{id:Long,parentId:Long,label:String,icon:String,hasChildren:Boolean,priority:Integer,subMenus:List<MenuOptionVO>}`,
`PrivilegeOptionVO{id:Long,intro:String,checked:Boolean}`, `RoleDTO{id:Long,code:String,name:String}`（位于 SDK auth 包）。

tj-user：`UserDTO{id:Long,cellPhone:String,name:String,type:Integer,roleId:Long,icon:String,job:String,intro:String,photo:String,username:String,email:String,qq:String,province:String,city:String,district:String,gender:Integer}`,
`UserFormDTO extends UserDTO{oldPassword:String,password:String}`, `UserPageQuery extends PageQuery{status:Integer,name:String,phone:String}`,
`StudentFormDTO{cellPhone:String,password:String,code:String}`, `UpdatePhoneDTO{cellPhone:String}`,
`UserDetailVO{id:Long,name:String,icon:String,cellPhone:String,username:String,email:String,qq:String,intro:String,province:String,city:String,district:String,gender:Integer,createTime:LocalDateTime,roleName:String}`,
`StudentPageVo{id:Long,name:String,icon:String,cellPhone:String,gender:Integer,courseAmount:Integer,createTime:LocalDateTime,status:Integer}`,
`TeacherPageVO{id:Long,name:String,icon:String,cellPhone:String,job:String,intro:String,courseAmount:Integer,examQuestionAmount:Integer,createTime:LocalDateTime,status:Integer,photo:String}`,
`StaffVO{id:Long,icon:String,cellPhone:String,name:String,roleId:Long,roleName:String,createTime:LocalDateTime,status:Integer}`,
`LoginUserDTO{userId:Long,type:Integer,roleId:Long,roleName:String,rememberMe:Boolean}`,
`LoginFormDTO{type:Integer,username:String,cellPhone:String,password:String,rememberMe:Boolean=false}`。

tj-course：`CourseBaseInfoSaveDTO{id:Long,name:String,thirdCateId:Long,coverUrl:String,free:Boolean,price:Integer,purchaseStartTime:LocalDateTime,purchaseEndTime:LocalDateTime,introduce:String,usePeople:String,detail:String,validDuration:Integer}`,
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
SDK 侧：`CourseDTO{id,name,categoryIdLv1/Lv2/Lv3,coverUrl,createTime,updateTime,price:Integer,duration:Integer,validDuration:Integer,free:Boolean,publishTime,sections:Integer,status:Byte,teacher:Long,courseType:Integer,updater:Long,step:Integer,sold:Integer,score:Integer,enable:Integer}`,
`CourseFullInfoDTO{id:Long,name:String,coverUrl:String,price:Integer,firstCateId:Long,secondCateId:Long,thirdCateId:Long,sectionNum:Integer,purchaseEndTime:LocalDateTime,validDuration:Integer,chapters:List<CatalogueDTO>,teacherIds:List<Long>}`,
`CatalogueDTO{id,index,name,mediaDuration,trailer,mediaName,mediaId,type,subjectNum,totalScore,canUpdate,sections:List<CatalogueDTO>}`,
`SectionInfoDTO{courseId:Long,mediaId:Long,trailer:Boolean,freeDuration:Integer}`, `MediaQuoteDTO{mediaId:Long,quoteNum:Integer}`,
`SubNumAndCourseNumDTO{teacherId:Long,courseNum:Integer,subjectNum:Integer}`。

tj-media：`MediaQuery extends PageQuery{name:String}`, `MediaUploadResultDTO{fileId:String,mediaUrl:String,coverUrl:String}`,
`MediaDTO{id:Long,filename:String,duration:Float,size:Long}`, `FileDTO{id:Long,filename:String,path:String}`,
`MediaVO{id:Long,filename:String,coverUrl:String,duration:Float,size:Long,useTimes:Integer,status:Integer,createTime:LocalDateTime,creater:String}`,
`VideoPlayVO{fileId:String,signature:String,mediaUrl:String}`。

tj-search：`CoursePageQuery extends PageQuery{keyword:String,categoryIdLv1:Long,categoryIdLv2:Long,categoryIdLv3:Long,free:Boolean,status:Integer,type:Integer,beginTime:LocalDateTime,endTime:LocalDateTime}`,
`CourseVO{id:Long,name:String,price:Long,teacher:String,icon:String,duration:Integer,coverUrl:String,sections:Integer,sold:Integer}`, `CategoryBasicDTO{id:Long,name:String,parentId:Long}`。

tj-exam：`QuestionFormDTO{id:Long,name:String,type:Integer,cateIds:List<Long>,difficulty:Integer,score:Integer,options:List<String>,answer:String,analysis:String}`,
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
`ExamRecordDetailItemVO{questionId:Long,questionName:String,questionType:Integer,options:List<String>,answer:String,correctAnswer:String,analysis:String,score:Integer,isCorrect:Boolean}`。

tj-learning：`LearningPlanDTO{courseId:Long,freq:Integer}`, `LearningRecordFormDTO{sectionType:Section.SectionType,lessonId:Long,sectionId:Long,duration:Integer,moment:Integer,commitTime:LocalDateTime}`,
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
`SignResultVO{signDays:Integer,signPoints:Integer=1,rewardPoints:Integer}`。

tj-remark：`LikeRecordFormDTO{bizId:Long,bizType:String,liked:Boolean}`, `CollectFormDTO{bizId:Long,bizType:String,collected:Boolean}`,
`CollectPageQuery extends PageQuery{bizType:String}`, `CollectVO{id:Long,bizId:Long,bizType:String,title:String,coverUrl:String,createTime:LocalDateTime}`。

tj-message：`NoticeTaskFormDTO{id:Long,templateId:Long,bizId:Long,bizType:String,name:String,partial:Boolean,pushTime:LocalDateTime,maxTimes:Integer,interval:Long,expireTime:LocalDateTime}`,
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
`UserInboxQuery extends PageQuery{type:Integer,read:Boolean}`。

tj-pay：`PayApplyFormDTO{bizOrderNo:Long,bizUserId:Long,amount:Integer,payChannelCode:String,payType:Integer,orderInfo:String}`,
`PayResultDTO{status:int,msg:String,bizOrderId:Long,payOrderNo:Long,payChannel:String,successTime:LocalDateTime}`,
`RefundApplyFormDTO{bizOrderNo:Long,bizRefundOrderNo:Long,refundAmount:Integer}`,
`RefundResultDTO{status:int,msg:String,bizPayOrderId:Long,bizRefundOrderId:Long,payOrderNo:Long,refundOrderNo:Long,payChannel:String,refundChannel:String}`,
`PayChannelDTO{id:Long,name:String,channelCode:String,channelPriority:Integer,channelIcon:String,status:Integer}`。

tj-trade：`PlaceOrderDTO{courseIds:List<Long>,couponIds:List<Long>,orderId:Long}`, `OrderPageQuery extends PageQuery{status:Integer}`,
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
`OrderCouponDTO{userCouponIds:List<Long>,courseList:List<OrderCourseDTO>}`。

tj-promotion：`CouponFormDTO{id:Long,name:String,specific:Boolean,scopes:List<Long>,discountType:DiscountType,thresholdAmount:Integer,discountValue:Integer,maxDiscountAmount:Integer,totalNum:Integer,userLimit:Integer,obtainWay:ObtainType}`,
`CouponIssueFormDTO{id:Long,issueBeginTime:LocalDateTime,issueEndTime:LocalDateTime,termDays:Integer,termBeginTime:LocalDateTime,termEndTime:LocalDateTime}`,
`CouponQuery extends PageQuery{type:Integer,status:Integer,name:String}`, `UserCouponQuery extends PageQuery{status:Integer}`, `CodeQuery extends PageQuery{couponId:Long,status:Integer}`,
`CouponPageVO{id:Long,name:String,specific:Boolean,discountType:DiscountType,thresholdAmount:Integer,discountValue:Integer,maxDiscountAmount:Integer,obtainWay:ObtainType,usedNum:Integer,issueNum:Integer,totalNum:Integer,createTime:LocalDateTime,issueBeginTime:LocalDateTime,issueEndTime:LocalDateTime,termDays:Integer,termBeginTime:LocalDateTime,termEndTime:LocalDateTime,status:CouponStatus}`,
`CouponDetailVO{id,name:String,scopes:List<CouponScopeVO{id:Long,name:String}>,discountType,thresholdAmount,discountValue,maxDiscountAmount:Integer,issueBeginTime,issueEndTime:LocalDateTime,termDays:Integer,termBeginTime,termEndTime:LocalDateTime,totalNum:Integer,userLimit:Integer,obtainWay:ObtainType}`,
`CouponVO{id:Long,name:String,specific:Boolean,discountType:DiscountType,thresholdAmount:Integer,discountValue:Integer,maxDiscountAmount:Integer,termDays:Integer,termEndTime:LocalDateTime,available:Boolean,received:Boolean}`,
`ExchangeCodeVO{id:Integer,code:String}`。

tj-data：`TodayDataVO{visits:Double,orderAmount:Double,orderNum:Integer,stuNewNum:Integer}`,
`TodayDataDTO{version:Integer,visits:Double,orderAmount:Double,orderNum:Integer,stuNewNum:Integer}`,
`EchartsVO{xAxis:List<AxisVO>,yAxis:List<AxisVO>,series:List<SerierVO>}`,
`AxisVO{type:String,max:Double,min:Double,average:Double,data:List<?>,interval:Double}`,
`SerierVO{name:String,type:String,data:List<?>,max:String,min:String}`,
`Top10DataVO{hot:List<CourseInfo>,hotSales:List<CourseInfo>}`, `CourseInfo{category:String,name:String,newStuNum:Integer,orderAmount:Double}`,
`Top10DataSetDTO{version:Integer=0,data:List<Top10DataSetUnitDTO{category:String,name:String,newStuNum:Integer,orderAmount:Double}>}`,
`BoardDataSetDTO{version:Integer,type:Integer,data:List<Double>}`。

状态枚举（用于前端文案映射）：
`OrderStatus{1待支付,2已支付,3已关闭,4已完成,5已报名,6申请退款}`,
`RefundStatus{1待审批,2学员取消退款,3同意退款,4拒绝退款,5退款成功,6退款失败}`,
`CourseStatus{1待上架,2已上架,3下架,4已完结}`, `UserStatus{0禁止使用,1已激活}`, `UserType{1其他员工,2学生,3老师}`,
`CouponStatus{1待发放,2未开始,3发放中,4发放结束,5暂停}`, `DiscountType{1每满减,2折扣,3无门槛,4满减}`,
`ObtainType{1手动领取,2发放兑换码}`, `UserCouponStatus{1未使用,2已使用,3已过期}`, `ExchangeCodeStatus{1待兑换,2已兑换,3兑换活动已结束}`,
`LessonStatus{0未学习,1学习中,2已学完,3已过期}`, `PlanStatus{0没有计划,1计划进行中}`, `QuestionStatus{0未查看,1已查看}`,
`SectionType{1视频,2考试}`, `NoticeType{0系统通知,1笔记通知,2问答通知,3其它通知,4私信}`, `TemplateStatus{0草稿,1使用中,2停用}`,
`FileStatus{1上传中,2已上传,3已处理}`, 支付侧 `PayStatus{0未提交,1待支付,2已关闭,3支付成功}`, 支付侧 `RefundStatus{0退款请求未提交,1未知,2退款成功,3退款失败}`。

所有 `*Amount`/`price`/`discountValue` 金额字段的单位均为**分**（管理端 UI 展示时除以 100 —— 参见 `tj-admin\src\api\marketing.js#formatRule`）。

---

### 2.1 tj-auth (`/auth`) — `tj-auth\src\main\java\com\tjxt\tjauth\Controller\`

`AccountController.java` —— 模块：认证 / 登录

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/auth/v2/accounts/login` | `loginByPw` | 请求体 `LoginFormDTO` | `R<String>`（访问令牌）+ `Set-Cookie: refresh` | 学员端（白名单） |
| POST | `/auth/v2/accounts/admin/login` | `adminLoginByPw` | 请求体 `LoginFormDTO` | `R<String>` + `Set-Cookie: admin-refresh` | 仅管理端（白名单） |
| POST | `/auth/v2/accounts/logout` | `logout` | 无（Cookie） | `R<Void>` + 清除两个 Cookie | 双端通用（白名单） |
| GET | `/auth/v2/accounts/refresh` | `refreshUserToken` | Cookie `refresh` | `R<String>` 新访问令牌 + 新 Cookie | 双端通用（白名单） |
| GET | `/auth/v2/accounts/admin/refresh` | `refreshAdminToken` | Cookie `admin-refresh` | `R<String>` 新访问令牌 + 新 Cookie | 仅管理端（白名单） |
| GET | `/auth/v2/accounts/admin/sessions` | `adminSessions` | 无 | `R<List<AdminSessionVO>>` | 已登录管理端会话 |
| DELETE | `/auth/v2/accounts/admin/sessions/{sessionId}` | `revokeAdminSession` | 无 | `R<Void>` | 已登录管理端会话 |
| DELETE | `/auth/v2/accounts/admin/sessions/others` | `revokeOtherAdminSessions` | 无 | `R<Integer>` 注销数量 | 已登录管理端会话 |
| DELETE | `/auth/v2/accounts/admin/sessions` | `revokeAllAdminSessions` | 无 | `R<Integer>` 注销数量 | 已登录管理端会话 |

`JwkController.java` —— 模块：认证（JWKS）

| GET | `/auth/v2/jwks` | `getJwk` | 无 | `Map{keys:[{kty,use,alg,n,e}]}`（`@Hidden`） | 内部调用 |

`MenuController.java` —— 模块：菜单管理

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/auth/v2/menus/parent/{pid}` | `listMenusByParent` | 路径参数 `pid:Long`（0 = 顶级菜单） | `List<MenuOptionVO>` | 仅管理端（`menu:view` → **当前返回 403**） |
| GET | `/auth/v2/menus/{id}` | `getMenuById` | 路径参数 `id:Long` | `MenuOptionVO` | 仅管理端（`menu:view`） |
| GET | `/auth/v2/menus` | `listMenuTree` | 无 | `List<MenuOptionVO>`（二级树） | 仅管理端（`menu:view`） |
| GET | `/auth/v2/menus/me` | `listMenuTreeByUser` | 无（身份来自令牌） | `List<MenuOptionVO>` | 双端通用（`isAuthenticated()` —— 该接口可用） |
| POST | `/auth/v2/menus` | `saveMenu` | 请求体 `MenuDTO` | `R<Void>` | 仅管理端（`menu:add`） |
| PUT | `/auth/v2/menus/{id}` | `updateMenu` | 请求体 `MenuDTO`，路径参数 `id:Long` | `R<Void>` | 仅管理端（`menu:edit`） |
| DELETE | `/auth/v2/menus/{id}` | `deleteMenu` | 路径参数 `id:Long` | `R<Void>` | 仅管理端（`menu:delete`） |
| POST | `/auth/v2/menus/role/{roleId}` | `bindRoleMenus` | 路径参数 `roleId:Long`，请求体 `List<Long>` menuIds | `R<Void>` | 仅管理端（`role:bind`） |
| DELETE | `/auth/v2/menus/role/{roleId}` | `deleteRoleMenus` | 路径参数 `roleId:Long`，请求体 `List<Long>` menuIds | `R<Void>` | 仅管理端（`role:unbind`） |

`PrivilegeController.java` —— 模块：权限管理（API 路径权限）

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/auth/v2/privileges` | `listAllPrivileges` | 查询参数 `PageQuery` | `PageDTO<PrivilegeDTO>` | 仅管理端（`privilege:view`） |
| GET | `/auth/v2/privileges/options/{menuId}` | `listAllPrivilegesOptionsByMenuId` | 路径参数 `menuId:Long` | `List<PrivilegeOptionVO>`（仅 `internal=false`） | 仅管理端（`privilege:view`） |
| GET | `/auth/v2/privileges/roles/{roleId}/{menuId}` | `listPrivilegeByRoleId` | 路径参数 `roleId:Long`、`menuId:Long` | `List<PrivilegeOptionVO>`（含 `checked` 选中状态） | 仅管理端（`privilege:view`） |
| POST | `/auth/v2/privileges` | `savePrivilege` | 请求体 `PrivilegeDTO` | `PrivilegeDTO` | 仅管理端（`privilege:add`） |
| PUT | `/auth/v2/privileges/{id}` | `updatePrivilege` | 请求体 `PrivilegeDTO`，路径参数 `id:Long` | `PrivilegeDTO` | 仅管理端（`privilege:edit`） |
| DELETE | `/auth/v2/privileges/{id}` | `removePrivilegeById` | 路径参数 `id:Long` | `R<Void>` | 仅管理端（`privilege:delete`） |
| POST | `/auth/v2/privileges/role/{roleId}` | `bindRolePrivileges` | 路径参数 `roleId:Long`，请求体 `List<Long>` privilegeIds | `R<Void>` | 仅管理端（`privilege:bind`） |
| DELETE | `/auth/v2/privileges/role/{roleId}` | `deleteRolePrivileges` | 路径参数 `roleId:Long`，请求体 `List<Long>` privilegeIds | `R<Void>` | 仅管理端（`privilege:unbind`） |

`RoleController.java` —— 模块：角色管理

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/auth/v2/roles/list` | `listAllRoles` | 无 | `List<RoleDTO>`（内置 + 自定义） | 仅管理端（`role:view`） |
| GET | `/auth/v2/roles` | `listStaffRoles` | 无 | `List<RoleDTO>`（仅 `type=CUSTOM`） | 仅管理端（`role:view`） |
| GET | `/auth/v2/roles/{id}` | `queryRoleById` | 路径参数 `id:Long` | `RoleDTO` | 仅管理端（`role:view`） |
| POST | `/auth/v2/roles` | `saveRole` | 请求体 `RoleDTO`（`type` 强制设为 CUSTOM） | `RoleDTO`（含新生成的 `id`） | 仅管理端（`role:add`） |
| PUT | `/auth/v2/roles/{id}` | `updateRole` | 请求体 `RoleDTO`，路径参数 `id:Long` | `R<Void>` | 仅管理端（`role:edit`） |
| DELETE | `/auth/v2/roles/{id}` | `deleteRole` | 路径参数 `id:Long` | `R<Void>` | 仅管理端（`role:delete`） |

### 2.2 tj-user (`/user`) — `tj-user\src\main\java\com\tjxt\tjuser\Controller\`

`UserController.java` —— 模块：用户管理

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/user/v2/users` | `saveUser` | 请求体 `UserDTO`（`type` 必填：1/2/3） | `R<Long>` 新 userId | 仅管理端 |
| PUT | `/user/v2/users/{id}` | `updateUser` | 路径参数 `id:Long`（以此为准），请求体 `UserDTO` | `R<Void>` | 仅管理端 |
| PUT | `/user/v2/users` | `updateCurrentUser` | 请求体 `UserFormDTO`（含 `oldPassword`、`password`） | `R<Void>` | 双端通用（本人） |
| PUT | `/user/v2/users/phone` | `updateCurrentUserPhone` | 请求体 `UpdatePhoneDTO{cellPhone}` | `R<Void>` | 双端通用（本人）—— **暂未校验短信验证码** |
| PUT | `/user/v2/users/{id}/password/default` | `resetPassword` | 路径参数 `id:Long` | `R<Void>` | 仅管理端 |
| PUT | `/user/v2/users/{id}/status/{status}` | `updateUserStatus` | 路径参数 `id:Long`、`status:Integer`（0/1） | `R<Void>` | 仅管理端 |
| GET | `/user/v2/users/me` | `me` | 无 | `UserDetailVO` | 双端通用（本人） |
| GET | `/user/v2/users/{id}` | `queryUserById` | 路径参数 `id:Long` | `UserDTO` | 仅管理端 |
| POST | `/user/v2/users/detail/{isStaff}` | `queryUserDetail` | 路径参数 `isStaff:boolean`，请求体 `LoginFormDTO` | `LoginUserDTO`（`@Hidden`，不在白名单中） | 内部调用 |
| GET | `/user/v2/users/list` | `queryUserByIds` | 查询参数 `ids:List<Long>` | `List<UserDTO>`（`@Hidden`） | 内部调用 |
| GET | `/user/v2/users/{id}/type` | `queryUserType` | 路径参数 `id:Long` | `Integer`（`@Hidden`） | 内部调用 |
| GET | `/user/v2/users/ids` | `exchangeUserIdWithPhone` | 查询参数 `phone:String` | `Long`（`@Hidden`） | 内部调用 |
| GET | `/user/v2/users/checkCellphone` | `checkCellPhone` | 查询参数 `cellphone:String` | `Boolean`（true = 可用） | 双端通用（白名单） |
| POST | `/user/v2/users/verify-code` | `sendVerifyCode` | 查询参数 `phone:String` | `R<Void>` | 双端通用（白名单；5 分钟内复用验证码作为限流） |

`StudentController.java` —— 模块：学员管理

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/user/v2/students/page` | `queryStudentPage` | 查询参数 `UserPageQuery` | `PageDTO<StudentPageVo>` | 仅管理端 |
| POST | `/user/v2/students/register` | `registerStudent` | 请求体 `StudentFormDTO` | `R<Void>` | 学员端（白名单） |
| PUT | `/user/v2/students/password` | `updateMyPassword` | 请求体 `StudentFormDTO` | `R<Void>` | 学员端（白名单） |

`TeacherController.java` —— 模块：教师管理

| GET | `/user/v2/teachers/page` | `queryTeacherPage` | 查询参数 `UserPageQuery` | `PageDTO<TeacherPageVO>` | 仅管理端 |

`StaffController.java` —— 模块：员工管理

| GET | `/user/v2/staffs/page` | `queryStaffPage` | 查询参数 `UserPageQuery` | `PageDTO<StaffVO>` | 仅管理端 |

### 2.3 tj-course (`/course`) — `tj-course\src\main\java\com\tjxt\tjcourse\Controller\`

`CourseController.java` —— 模块：课程管理（编排 + 管理端列表 + 门户详情）

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/course/v2/courses/baseInfo/{id}` | `baseInfo` | 路径参数 `id:Long`，查询参数 `see:Boolean=1`（1=查看，0=编辑） | `CourseBaseInfoVO` | 管理端/教师 |
| POST | `/course/v2/courses/baseInfo/save` | `save` | 请求体 `CourseBaseInfoSaveDTO` | `CourseSaveVO{id}` | 管理端/教师 |
| GET | `/course/v2/courses/catas/{id}` | `catas` | 路径参数 `id:Long`，查询参数 `see:Boolean=1`、`withPractice:Boolean=1` | `List<CataVO>` | 管理端/教师 |
| POST | `/course/v2/courses/catas/save/{id}/{step}` | `catasSave` | 路径参数 `id:Long`、`step:Integer`（可选），请求体 `List<CataSaveDTO>` | `R<Void>` | 管理端/教师 |
| POST | `/course/v2/courses/media/save/{id}` | `mediaSave` | 路径参数 `id:Long`，请求体 `List<CourseMediaDTO>` | `R<Void>` | 管理端/教师 |
| POST | `/course/v2/courses/subjects/save/{id}` | `saveSuject` | 路径参数 `id:Long`，请求体 `List<CataSubjectDTO>` | `R<Void>` | 管理端/教师 |
| GET | `/course/v2/courses/subjects/get/{id}` | `getSuject` | 路径参数 `id:Long`（小节/练习 ID） | `List<CataSimpleSubjectVO>` | 管理端/教师 |
| GET | `/course/v2/courses/teachers/{id}` | `teacher` | 路径参数 `id:Long`，查询参数 `see:Boolean=1` | `List<CourseTeacherVO>` | 管理端/教师 |
| POST | `/course/v2/courses/teachers/save` | `teachersSave` | 请求体 `CourseTeacherSaveDTO` | `R<Void>` | 管理端/教师 |
| POST | `/course/v2/courses/upShelf` | `upShelf` | 请求体 `CourseIdDTO{id}` | `R<Void>` | 仅管理端（上架发布） |
| GET | `/course/v2/courses/checkBeforeUpShelf/{id}` | `checkBeforeUpShelf` | 路径参数 `id:Long` | `R<Void>`（不满足时抛异常并附原因） | 仅管理端 |
| POST | `/course/v2/courses/downShelf` | `downShelf` | 请求体 `CourseIdDTO{id}` | `R<Void>` | 仅管理端 |
| DELETE | `/course/v2/courses/delete/{id}` | `deleteById` | 路径参数 `id:Long` | `R<Void>`（同时删除正式表与草稿表） | 仅管理端 |
| GET | `/course/v2/courses/simpleInfo/list` | `getSimpleInfoList` | 查询参数 `CourseSimpleInfoListDTO` | `List<CourseSimpleInfoDTO>` | 内部/管理端 |
| GET | `/course/v2/courses/catas/index/list/{id}` | `catasIndexList` | 路径参数 `id:Long` | `List<CataSimpleInfoVO>` | 管理端/教师 |
| GET | `/course/v2/courses/generator` | `generator` | 无 | `CourseCataIdVO{id}`（为新练习生成雪花 ID） | 管理端/教师 |
| GET | `/course/v2/courses/page` | `queryForPage` | 查询参数 `CoursePageQuery` | `PageDTO<CoursePageVO>`（`status` 为 1/3 时查草稿表，否则查已发布表） | 仅管理端 |
| GET | `/course/v2/courses/checkName` | `checkNameExist` | 查询参数 `id:Long`（可选）、`name:String` | `NameExistVO` | 管理端/教师 |
| GET | `/course/v2/courses/{id}/catalogs` | `queryCourseAndCatalogById` | 路径参数 `id:Long` | `CourseAndSectionVO`（含当前用户学习进度） | 学员端 |

`CourseInfoController.java`（`/v2/course`，单数形式）—— 模块：课程信息（跨服务调用）

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/course/v2/course/infoByTeacherIds` | `infoByTeacherIds` | 查询参数 `teacherIds:List<Long>` | `List<SubNumAndCourseNumDTO>` | 内部调用 |
| GET | `/course/v2/course/section/{id}` | `sectionInfo` | 路径参数 `id:Long`（仅限小节） | `SectionInfoDTO` | 内部调用 |
| GET | `/course/v2/course/media/useInfo` | `mediaUserInfo` | 查询参数 `mediaIds:List<Long>` | `List<MediaQuoteDTO>` | 内部调用 |
| GET | `/course/v2/course/{id}/searchInfo` | `getSearchInfo` | 路径参数 `id:Long` | `CourseDTO` | 内部调用 |
| GET | `/course/v2/course/{id}` | `getById` | 路径参数 `id:Long`，查询参数 `withCatalogue:boolean`、`withTeachers:boolean` | `CourseFullInfoDTO` | 内部调用（门户课程详情页会读取） |
| GET | `/course/v2/course/getCateNameMap` | `queryByThirdCateIds` | 查询参数 `thirdCateIdList:List<Long>` | `Map<Long,String>`（`@Hidden`） | 内部调用 |
| GET | `/course/v2/course/name` | `queryCoursesIdByName` | 查询参数 `name:String` | `List<Long>` | 内部调用 |

`CatalogueController.java` —— 模块：章节 / 目录

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/course/v2/catalogues/batchQuery/{ids}` | `batchQuery` | 路径参数 `ids:List<Long>`（逗号分隔） | `List<CataSimpleInfoVO>` | 内部/双端 |
| GET | `/course/v2/catalogues/querySectionInfoById/{id}` | `querySectionInfoById` | 路径参数 `id:Long` | `CataSimpleInfoVO` | 内部/双端 |

`CategoryController.java` —— 模块：课程分类

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/course/v2/categorys/list` | `list` | 查询参数 `CategoryListDTO{status,name}` | `List<CategoryVO>` | 仅管理端 |
| GET | `/course/v2/categorys/{id}` | `get` | 路径参数 `id:Long` | `CategoryInfoVO` | 仅管理端 |
| POST | `/course/v2/categorys/add` | `add` | 请求体 `CategoryAddDTO` | `R<Void>` | 仅管理端 |
| DELETE | `/course/v2/categorys/{id}` | `delete` | 路径参数 `id:Long` | `R<Void>` | 仅管理端 |
| PUT | `/course/v2/categorys/disableOrEnable` | `disableOrEnable` | 请求体 `CategoryDisableOrEnableDTO` | `R<Void>` | 仅管理端 |
| PUT | `/course/v2/categorys/update` | `updateCategory` | 请求体 `CategoryUpdateDTO` | `R<Void>` | 仅管理端 |
| GET | `/course/v2/categorys/all` | `all` | 查询参数 `admin:Boolean=0` | `List<SimpleCategoryVO>` | 双端通用 |
| GET | `/course/v2/categorys/getAllOfOneLevel` | `allOfOneLevel` | 无 | `List<CategoryVO>`（平铺列表） | 双端通用 |

`CourseEvaluationController.java` —— 模块：课程评价

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/course/v2/evaluations` | `saveEvaluation` | 请求体 `CourseEvaluationFormDTO` | `R<Void>`（新增或更新，按用户+课程唯一） | 学员端 |
| GET | `/course/v2/evaluations/page` | `queryEvaluationPage` | 查询参数 `CourseEvaluationPageQuery` | `PageDTO<CourseEvaluationVO>` | 双端通用（匿名时不返回昵称/头像） |
| GET | `/course/v2/evaluations/summary` | `queryEvaluationSummary` | 查询参数 `courseId:Long` | `CourseEvaluationSummaryVO` | 双端通用 |
| GET | `/course/v2/evaluations/mine` | `queryMyEvaluation` | 查询参数 `courseId:Long` | `CourseEvaluationVO`（未评价时为 null） | 学员端 |

### 2.4 tj-media (`/media`) — `tj-media\src\main\java\com\tjxt\tjmedia\Controller\`

`MediaController.java` —— 模块：媒资管理

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/media/v2/medias` | `queryMediaPage` | 查询参数 `MediaQuery{name,pageNo,pageSize,...}` | `PageDTO<MediaVO>` | 仅管理端 |
| POST | `/media/v2/medias` | `saveMedia` | 请求体 `MediaUploadResultDTO` | `MediaDTO` | 仅管理端（VOD 上传完成后回调入库） |
| GET | `/media/v2/medias/signature/upload` | `getUploadSignature` | 无 | `R<String>` 上传签名 | 仅管理端 |
| GET | `/media/v2/medias/signature/play` | `getPlaySignature` | 查询参数 `sectionId:Long` | `VideoPlayVO` | 学员端 |
| GET | `/media/v2/medias/signature/preview` | `getPreviewSignature` | 查询参数 `mediaId:Long` | `VideoPlayVO` | 仅管理端 |
| DELETE | `/media/v2/medias/{mediaId}` | `deleteMedia` | 路径参数 `mediaId:Long` | `R<Void>` | 仅管理端 |
| DELETE | `/media/v2/medias` | `deleteMedias` | 查询参数 `ids:List<Long>` | `R<Void>` | 仅管理端 |

`FileController.java` —— 模块：文件管理

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/media/v2/files` | `uploadFile` | `multipart/form-data` 字段 `file` | `FileDTO` | 仅管理端 |
| GET | `/media/v2/files/{id}` | `getFileInfo` | 路径参数 `id:Long` | `FileDTO` | 双端通用 |
| DELETE | `/media/v2/files/{id}` | `deleteFileById` | 路径参数 `id:Long` | `R<Void>` | 仅管理端 |

### 2.5 tj-exam (`/exam`) — `tj-exam\src\main\java\com\tjxt\tjxeam\Controller\`

`QuestionController.java` —— 模块：题库管理

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/exam/v2/questions` | `addQuestion` | 请求体 `QuestionFormDTO` | `R<Void>` | 管理端/教师 |
| PUT | `/exam/v2/questions/{id}` | `updateQuestion` | 路径参数 `id:Long`，请求体 `QuestionFormDTO` | `R<Void>` | 管理端/教师 |
| DELETE | `/exam/v2/questions/{id}` | `deleteQuestionById` | 路径参数 `id:Long` | `R<Void>` | 管理端/教师 |
| GET | `/exam/v2/questions/page` | `queryQuestionByPage` | 查询参数 `QuestionPageQuery` | `PageDTO<QuestionPageVO>` | 管理端/教师 |
| GET | `/exam/v2/questions/{id}` | `queryQuestionDetailById` | 路径参数 `id:Long` | `QuestionDetailVO` | 管理端/教师 |
| GET | `/exam/v2/questions/list` | `queryQuestionByIds` | 查询参数 `ids:List<Long>` | `List<QuestionDTO>` | 内部调用 |
| GET | `/exam/v2/questions/scores` | `queryQuestionScores` | 查询参数 `ids:List<Long>` | `Map<Long,Integer>` | 内部调用 |
| GET | `/exam/v2/questions/numOfTeacher` | `countSubjectNumOfTeacher` | 查询参数 `ids:List<Long>` | `Map<Long,Integer>` | 仅管理端（教师出题量统计） |
| GET | `/exam/v2/questions/listOfBiz` | `queryQuestionByBizId` | 查询参数 `bizId:Long` | `List<QuestionDTO>` | 内部调用 |
| GET | `/exam/v2/questions/checkName` | `checkNameValid` | 查询参数 `name:String` | `Boolean` | 管理端/教师 |

`QuestionBizController.java` —— 模块：题目 ↔ 业务关联

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/exam/v2/question-biz/list` | `saveQuestionBizInfoBatch` | 请求体 `List<QuestionBizDTO>` | `R<Void>` | 内部调用 |
| GET | `/exam/v2/question-biz/biz/{id}` | `queryQuestionIdsByBizId` | 路径参数 `id:Long` | `List<QuestionBizDTO>` | 内部调用 |
| GET | `/exam/v2/question-biz/biz/list` | `queryQuestionIdsByBizIds` | 查询参数 `ids:List<Long>` | `List<QuestionBizDTO>` | 内部调用 |
| GET | `/exam/v2/question-biz/scores` | `queryQuestionScoresByBizIds` | 查询参数 `ids:List<Long>` | `Map<Long,Integer>` | 内部调用 |

`ExamController.java` —— 模块：考试 / 练习作答（身份均取自令牌，无 `userId` 参数）

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/exam/v2/exams` | `getExam` | 请求体 `ExamFormDTO{sectionId,type,courseId}` | `ExamVO`（不含正确答案） | 学员端 |
| POST | `/exam/v2/exams/details` | `submitExam` | 请求体 `ExamSubmitDTO` | `ExamResultVO` | 学员端 |
| GET | `/exam/v2/exams/page` | `queryMyExamPage` | 查询参数 `ExamRecordPageQuery`（仅分页参数） | `PageDTO<ExamRecordVO>` | 学员端（**“我的”**记录） |
| GET | `/exam/v2/exams/details` | `queryExamRecordDetail` | 查询参数 `id:Long`（考试记录 ID） | `ExamRecordDetailVO` | 学员端 |

### 2.6 tj-learning (`/learning`) — `tj-learning\src\main\java\com\tjxt\tjlearning\Controller\`

`LearningLessonController.java` —— 模块：学习课表 / 学习计划

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/learning/v2/lessons/page` | `queryMyLessons` | 查询参数 `PageQuery` | `PageDTO<LearningLessonVO>` | 学员端（我的课程） |
| GET | `/learning/v2/lessons/now` | `queryMyCurrentLesson` | 无 | `LearningLessonVO` | 学员端 |
| GET | `/learning/v2/lessons/{courseId}` | `queryLessonByCourseId` | 路径参数 `courseId:Long` | `LearningLessonVO` | 学员端 |
| DELETE | `/learning/v2/lessons/{courseId}` | `deleteCourseFromLesson` | 路径参数 `courseId:Long` | `R<Void>` | 学员端 |
| GET | `/learning/v2/lessons/{courseId}/count` | `countLearningLessonByCourse` | 路径参数 `courseId:Long` | `Integer` | 双端通用（课程详情“学习人数”） |
| GET | `/learning/v2/lessons/{courseId}/valid` | `isLessonValid` | 路径参数 `courseId:Long` | `Long`（已报名则返回 lessonId） | 学员端 |
| POST | `/learning/v2/lessons/plans` | `createLearningPlans` | 请求体 `LearningPlanDTO{courseId,freq}` | `R<Void>` | 学员端 |
| GET | `/learning/v2/lessons/plans` | `queryMyPlans` | 查询参数 `PageQuery` | `LearningPlanPageVO` | 学员端 |

`LearningRecordController.java` —— 模块：学习记录

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/learning/v2/learning-records/course/{courseId}` | `queryLearningRecordByCourse` | 路径参数 `courseId:Long` | `LearningLessonDTO` | 学员端 |
| POST | `/learning/v2/learning-records` | `addLearningRecord` | 请求体 `LearningRecordFormDTO` | `R<Void>` | 学员端 |

`NoteController.java` —— 模块：学习笔记

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/learning/v2/notes` | `saveNote` | 请求体 `NoteFormDTO` | `R<Void>` | 学员端 |
| POST | `/learning/v2/notes/gathers/{id}` | `gatherNote` | 路径参数 `id:Long` | `R<Void>` | 学员端 |
| DELETE | `/learning/v2/notes/gathers/{id}` | `removeGatherNote` | 路径参数 `id:Long` | `R<Void>` | 学员端 |
| PUT | `/learning/v2/notes/{id}` | `updateNote` | 路径参数 `id:Long`，请求体 `NoteFormDTO` | `R<Void>` | 学员端 |
| DELETE | `/learning/v2/notes/{id}` | `removeMyNote` | 路径参数 `id:Long` | `R<Void>` | 学员端 |
| GET | `/learning/v2/notes/page` | `queryNotePage` | 查询参数 `NotePageQuery` | `PageDTO<NoteVO>` | 学员端 |

`NoteAdminController.java`（`/v2/admin/notes`）—— 模块：笔记审核管理

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/learning/v2/admin/notes/page` | `queryNotePageForAdmin` | 查询参数 `NoteAdminPageQuery` | `PageDTO<NoteAdminVO>` | 仅管理端 |
| GET | `/learning/v2/admin/notes/{id}` | `queryNoteDetailForAdmin` | 路径参数 `id:Long` | `NoteAdminDetailVO` | 仅管理端 |
| PUT | `/learning/v2/admin/notes/{id}/hidden/{hidden}` | `hiddenNote` | 路径参数 `id:Long`、`hidden:Boolean` | `R<Void>` | 仅管理端 |

`InteractionQuestionController.java` —— 模块：互动问答（提问）

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/learning/v2/questions` | `saveQuestion` | 请求体 `QuestionFormDTO` | `R<Void>` | 学员端 |
| PUT | `/learning/v2/questions/{id}` | `updateQuestion` | 路径参数 `id:Long`，请求体 `QuestionFormDTO` | `R<Void>` | 学员端 |
| GET | `/learning/v2/questions/page` | `queryQuestionPage` | 查询参数 `QuestionPageQuery` | `PageDTO<QuestionVO>` | 双端通用 |
| GET | `/learning/v2/questions/{id}` | `queryQuestionById` | 路径参数 `id:Long` | `QuestionVO` | 双端通用 |
| DELETE | `/learning/v2/questions/{id}` | `deleteQuestion` | 路径参数 `id:Long` | `R<Void>` | 学员端（仅本人） |

`InteractionQuestionAdminController.java`（`/v2/admin/questions`）—— 模块：问答审核管理

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/learning/v2/admin/questions/page` | `queryQuestionPageAdmin` | 查询参数 `QuestionAdminPageQuery` | `PageDTO<QuestionAdminVO>` | 仅管理端 |
| GET | `/learning/v2/admin/questions/{id}` | `queryQuestionByIdAdmin` | 路径参数 `id:Long` | `QuestionAdminVO` | 仅管理端 |
| PUT | `/learning/v2/admin/questions/{id}/hidden/{hidden}` | `hiddenQuestion` | 路径参数 `id:Long`、`hidden:Boolean` | `R<Void>` | 仅管理端 |

`InteractionReplyController.java` —— 模块：互动问答（回答/评论）

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/learning/v2/replies` | `saveReply` | 请求体 `ReplyDTO` | `R<Void>` | 双端通用 |
| GET | `/learning/v2/replies/page` | `queryReplyPage` | 查询参数 `ReplyPageQuery` | `PageDTO<ReplyVO>` | 双端通用 |

`InteractionReplyAdminController.java`（`/v2/admin/replies`）—— 模块：回答/评论审核管理

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| PUT | `/learning/v2/admin/replies/{id}/hidden/{hidden}` | `hiddenReply` | 路径参数 `id:Long`、`hidden:Boolean` | `R<Void>` | 仅管理端 |
| GET | `/learning/v2/admin/replies/page` | `queryReplyPage` | 查询参数 `ReplyPageQuery` | `PageDTO<ReplyVO>` | 仅管理端 |
| GET | `/learning/v2/admin/replies/{id}` | `queryReplyById` | 路径参数 `id:Long` | `ReplyVO` | 仅管理端 |

`PointsBoardController.java` —— 模块：积分排行榜

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/learning/v2/boards` | `queryPointsBoardBySeason` | 查询参数 `PointsBoardQuery{season,pageNo,pageSize}` | `PointsBoardVO` | 学员端 |
| GET | `/learning/v2/boards/seasons/list` | `queryPointsBoardSeasons` | 无 | `List<PointsBoardSeasonVO>`（已开启的赛季） | 学员端 |

`PointsRecordController.java` —— 模块：积分记录

| GET | `/learning/v2/points/today` | `queryMyPointsToday` | 无 | `List<PointsStatisticsVO>` | 学员端 |

`SignRecordController.java` —— 模块：签到

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/learning/v2/sign-records` | `addSignRecords` | 无 | `SignResultVO` | 学员端 |
| GET | `/learning/v2/sign-records` | `querySignRecords` | 无 | `Byte[]`（本月签到状态位图） | 学员端 |

### 2.7 tj-remark (`/remark`) — `tj-remark\src\main\java\com\tjxt\tjremark\Controller\`

`LikedRecordController.java` —— 模块：点赞

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/remark/v2/likes` | `addLikeRecord` | 请求体 `LikeRecordFormDTO{bizId,bizType,liked}` | `R<Void>` | 双端通用 |
| GET | `/remark/v2/likes/list` | `isBizLiked` | 查询参数 `bizIds:List<Long>`（**必填**）、`bizType:String`（实际必填：`QA`/`NOTE`，为空则返回空集合） | `Set<Long>` 已点赞的 bizId 集合 | 双端通用 |

`CollectRecordController.java` —— 模块：收藏

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/remark/v2/collects` | `addCollectRecord` | 请求体 `CollectFormDTO{bizId,bizType,collected}` | `R<Void>` | 学员端 |
| GET | `/remark/v2/collects/list` | `isBizCollected` | 查询参数 `bizIds:List<Long>` | `Set<Long>` | 学员端 |
| GET | `/remark/v2/collects/page` | `queryMyCollectPage` | 查询参数 `CollectPageQuery{bizType,pageNo,pageSize}` | `PageDTO<CollectVO>` | 学员端 |

### 2.8 tj-message (`/message`) — `tj-message\message-service\src\main\java\com\tjxt\messageservice\Controller\`

`NoticeTaskController.java` —— 模块：通知任务

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/message/v2/notice-tasks` | `saveNoticeTask` | 请求体 `NoticeTaskFormDTO` | `R<Long>` 新记录 ID | 仅管理端 |
| PUT | `/message/v2/notice-tasks/{id}` | `updateNoticeTask` | 路径参数 `id:Long`，请求体 `NoticeTaskFormDTO` | `R<Void>` | 仅管理端 |
| GET | `/message/v2/notice-tasks` | `queryNoticeTasks` | 查询参数 `NoticeTaskPageQuery` | `PageDTO<NoticeTaskDTO>` | 仅管理端 |
| GET | `/message/v2/notice-tasks/{id}` | `queryNoticeTask` | 路径参数 `id:Long` | `NoticeTaskDTO` | 仅管理端 |

`NoticeTemplateController.java` —— 模块：通知模板

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/message/v2/notice-templates` | `saveNoticeTemplate` | 请求体 `NoticeTemplateFormDTO` | `R<Long>` | 仅管理端 |
| PUT | `/message/v2/notice-templates/{id}` | `updateNoticeTemplate` | 路径参数 `id:Long`，请求体 `NoticeTemplateFormDTO` | `R<Void>` | 仅管理端 |
| GET | `/message/v2/notice-templates` | `queryNoticeTemplates` | 查询参数 `NoticeTemplatePageQuery` | `PageDTO<NoticeTemplateDTO>` | 仅管理端 |
| GET | `/message/v2/notice-templates/{id}` | `queryNoticeTemplate` | 路径参数 `id:Long` | `NoticeTemplateDTO` | 仅管理端 |

`MessageTemplateController.java` —— 模块：短信模板

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/message/v2/message-templates` | `saveMessageTemplate` | 请求体 `MessageTemplateFormDTO` | `R<Long>` | 仅管理端 |
| PUT | `/message/v2/message-templates/{id}` | `updateMessageTemplate` | 路径参数 `id:Long`，请求体 `MessageTemplateFormDTO` | `R<Void>` | 仅管理端 |
| GET | `/message/v2/message-templates` | `queryMessageTemplates` | 查询参数 `MessageTemplatePageQuery` | `PageDTO<MessageTemplateDTO>` | 仅管理端 |
| GET | `/message/v2/message-templates/{id}` | `queryMessageTemplate` | 路径参数 `id:Long` | `MessageTemplateDTO` | 仅管理端 |

`SmsThirdPlatformController.java` —— 模块：第三方短信平台

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/message/v2/sms-platforms` | `saveSmsThirdPlatform` | 请求体 `SmsThirdPlatformFormDTO` | `R<Long>` | 仅管理端 |
| PUT | `/message/v2/sms-platforms/{id}` | `updateSmsThirdPlatform` | 路径参数 `id:Long`，请求体 `SmsThirdPlatformFormDTO` | `R<Void>` | 仅管理端 |
| GET | `/message/v2/sms-platforms` | `querySmsThirdPlatforms` | 查询参数 `SmsThirdPlatformPageQuery` | `PageDTO<SmsThirdPlatformDTO>` | 仅管理端 |
| GET | `/message/v2/sms-platforms/{id}` | `querySmsThirdPlatform` | 路径参数 `id:Long` | `SmsThirdPlatformDTO` | 仅管理端 |

`SmsController.java` —— 模块：短信发送

| POST | `/message/v2/sms/message` | `sendMessage` | 请求体 `SmsInfoDTO{templateCode,templateParams:Map<String,String>,phones:Iterable<String>}` | `R<Void>`（异步发送） | 内部调用 |

`UserInboxController.java` —— 模块：消息中心（收件箱）

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/message/v2/inboxes` | `sentMessageToUser` | 请求体 `UserInboxFormDTO{userId,content,bizId,bizType}` | `R<Long>` 新消息 ID | 双端通用（任意已登录用户均可私信任意 userId） |
| GET | `/message/v2/inboxes` | `queryUserInBoxesPage` | 查询参数 `UserInboxQuery{type:Integer,read:Boolean,pageNo,pageSize}` | `PageDTO<UserInboxDTO>`（我的收件箱） | 双端通用 |
| PUT | `/message/v2/inboxes/{id}/read` | `markRead` | 路径参数 `id:Long` | `R<Void>`（非本人消息返回 403） | 双端通用 |
| PUT | `/message/v2/inboxes/read-all` | `markAllRead` | 无 | `R<Void>` | 双端通用 |
| GET | `/message/v2/inboxes/unread-count` | `countUnread` | 无 | `R<Integer>` | 双端通用 |

### 2.9 tj-trade (`/trade` 或 `/order`) — `tj-trade\src\main\java\com\tjxt\tjtrade\Controller\`

以下所有接口均可通过**两个**前缀访问，例如 `/trade/v2/orders/page` 与 `/order/v2/orders/page`。

`OrderController.java` —— 模块：订单

| 方法 | 路径（`/trade` \| `/order`） | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/trade/v2/orders/page` | `queryMyOrderPage` | 查询参数 `OrderPageQuery{status,pageNo,pageSize,...}` | `PageDTO<OrderPageVO>` | 学员端（**我的**订单） |
| GET | `/trade/v2/orders/{id}` | `queryOrderById` | 路径参数 `id:Long` | `OrderVO` | 学员端（本人） |
| GET | `/trade/v2/orders/{id}/status` | `queryOrderStatus` | 路径参数 `id:Long` | `PlaceOrderResultVO` | 学员端（支付后轮询状态） |
| GET | `/trade/v2/orders/prePlaceOrder` | `prePlaceOrder` | 查询参数 `courseIds:List<Long>` | `OrderConfirmVO` | 学员端 |
| POST | `/trade/v2/orders/placeOrder` | `placeOrder` | 请求体 `PlaceOrderDTO` | `PlaceOrderResultVO` | 学员端 |
| POST | `/trade/v2/orders/freeCourse/{courseId}` | `enrolledFreeCourse` | 路径参数 `courseId:Long` | `PlaceOrderResultVO` | 学员端 |
| PUT | `/trade/v2/orders/{id}/cancel` | `cancelOrder` | 路径参数 `id:Long` | `R<Void>`（取消原因为 `USER_CANCEL`） | 学员端 |
| DELETE | `/trade/v2/orders/{id}` | `deleteOrder` | 路径参数 `id:Long` | `R<Void>` | 学员端 |

`OrderDetailController.java` —— 模块：子订单（管理端订单台账）

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/trade/v2/order-details/page` | `queryDetailForPage` | 查询参数 `OrderDetailPageQuery{id,status,refundStatus,payChannel,mobile,orderStartTime,orderEndTime,pageNo,pageSize}` | `PageDTO<OrderDetailPageVO>` | **仅管理端**（唯一的跨用户订单列表接口） |
| GET | `/trade/v2/order-details/{id}` | `queryOrdersDetailProgress` | 路径参数 `id:Long`（子订单 ID） | `OrderDetailAdminVO`（含 `nodes` 进度节点） | 仅管理端 |
| GET | `/trade/v2/order-details/course/{id}` | `checkCourseOrderInfo` | 路径参数 `id:Long`（课程 ID） | `Boolean` | 内部调用 |
| GET | `/trade/v2/order-details/enrollNum` | `countEnrollNumOfCourse` | 查询参数 `courseIdList:List<Long>` | `Map<Long,Integer>` | 内部/管理端 |
| GET | `/trade/v2/order-details/enrollCourse` | `countEnrollCourseOfStudent` | 查询参数 `studentIds:List<Long>` | `Map<Long,Integer>` | 内部/管理端 |
| GET | `/trade/v2/order-details/purchaseInfo` | `getPurchaseInfoOfCourse` | 查询参数 `courseId:Long` | `CoursePurchaseInfoDTO{enrollNum,refundNum,realPayAmount}` | 仅管理端（课程营收统计） |

`CartController.java` —— 模块：购物车

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/trade/v2/carts` | `addCourse2Cart` | 请求体 `CartsAddDTO{courseId}` | `R<Void>` | 学员端 |
| GET | `/trade/v2/carts` | `getMyCarts` | 无 | `List<CartVO>` | 学员端 |
| DELETE | `/trade/v2/carts/{id}` | `deleteCartById` | 路径参数 `id:Long` | `R<Void>` | 学员端 |
| DELETE | `/trade/v2/carts` | `deleteCartByIds` | 查询参数 `ids:List<Long>` | `R<Void>` | 学员端 |

`RefundApplyController.java` —— 模块：退款申请

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/trade/v2/refund-apply` | `applyRefund` | 请求体 `RefundFormDTO{orderDetailId,refundReason,questionDesc}` | `R<Void>` | 学员端 |
| PUT | `/trade/v2/refund-apply/approval` | `approveRefundApply` | 请求体 `ApproveFormDTO{id,approveType,approveOpinion,remark}` | `R<Void>` | **仅管理端**（审批通过/驳回） |
| PUT | `/trade/v2/refund-apply/cancel` | `cancelRefundApply` | 请求体 `RefundCancelDTO{id,orderDetailId}` | `R<Void>` | 学员端 |
| GET | `/trade/v2/refund-apply/page` | `queryRefundApplyByPage` | 查询参数 `RefundApplyPageQuery` | `PageDTO<RefundApplyPageVO>` | 仅管理端 |
| GET | `/trade/v2/refund-apply/{id}` | `queryRefundDetailById` | 路径参数 `id:Long` | `RefundApplyVO` | 仅管理端 |
| GET | `/trade/v2/refund-apply/detail/{id}` | `queryRefundDetailByDetailId` | 路径参数 `id:Long`（子订单 ID） | `RefundApplyVO` | 双端通用 |
| GET | `/trade/v2/refund-apply/next` | `nextRefundApplyToApprove` | 无 | `RefundApplyVO`（下一条待审批记录，可能为 null） | 仅管理端 |

`PayController.java` —— 模块：交易侧支付

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/trade/v2/pay/order` | `applyPayOrder` | 请求体 `PayApplyFormDTO{orderId,payChannelCode}` | `R<String>` 支付二维码链接 | 学员端 |
| GET | `/trade/v2/pay/channels` | `queryPayChannels` | 无 | `List<PayChannelVO>` | 学员端 |

### 2.10 tj-pay (`/pay`) — `tj-pay\pay-service\src\main\java\com\tjxt\payservice\Controller\`

`PayOrderController.java` —— 模块：支付单

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/pay/v2/pay-orders` | `applyPayOrder` | 请求体 `PayApplyFormDTO` | `R<String>` 支付链接 | 学员端/内部 |
| GET | `/pay/v2/pay-orders/{bizOrderId}/status` | `queryPayResult` | 路径参数 `bizOrderId:Long` | `PayResultDTO` | 双端通用（订单状态轮询） |

`RefundOrderController.java` —— 模块：退款单

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/pay/v2/refund-orders` | `applyRefund` | 请求体 `RefundApplyFormDTO` | `RefundResultDTO` | 内部调用（交易/退款流程） |
| GET | `/pay/v2/refund-orders/{bizRefundOrderId}/status` | `queryRefundResult` | 路径参数 `bizRefundOrderId:Long` | `RefundResultDTO`（未知时为 null） | 内部/双端 |

`PayChannelController.java` —— 模块：支付渠道配置

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/pay/v2/pay-channels/list` | `listAllPayChannels` | 无 | `List<PayChannelDTO>` | 仅管理端 |
| POST | `/pay/v2/pay-channels` | `addPayChannel` | 请求体 `PayChannelDTO` | `R<Long>` | 仅管理端 |
| PUT | `/pay/v2/pay-channels/{id}` | `updatePayChannel` | 路径参数 `id:Long`（以此为准），请求体 `PayChannelDTO` | `R<Void>` | 仅管理端 |

`NotifyController.java` —— 模块：支付渠道回调

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/pay/notify/alipay` **与** `/pay/v2/notify/alipay` | `handleAliPayNotify` | 表单 `MultiValueMap<String,String>` | 纯文本 `success` | 支付渠道回调（白名单、`@Hidden`，网关**不加**网关标记，因此不做 `R` 包装） |
| POST | `/pay/notify/wxpay` **与** `/pay/v2/notify/wxpay` | `handleWxPayNotify` | 原始 XML 请求体 | 微信支付 V2 XML 响应 | 支付渠道回调 |
| POST | `/pay/notify/refund/wxpay` **与** `/pay/v2/notify/refund/wxpay` | `handleWxPayRefundNotify` | 原始 XML 请求体 | 微信支付 V2 XML 响应 | 支付渠道回调 |

（渠道编码定义于 `PayConstants.ALI_CHANNEL_CODE` / `WX_CHANNEL_CODE`；具体字面量位于 `tj-pay\pay-domain\...\Constants\PayConstants.java`，此处不展开。）

### 2.11 tj-promotion (`/promotion`) — `tj-promotion\src\main\java\com\tjxt\tjpromotion\Controller\`

`CouponController.java` —— 模块：优惠券配置（管理端）

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/promotion/v2/coupons` | `saveCoupon` | 请求体 `CouponFormDTO` | `R<Void>` | 仅管理端 |
| GET | `/promotion/v2/coupons/page` | `queryCouponByPage` | 查询参数 `CouponQuery{type,status,name,pageNo,pageSize}` | `PageDTO<CouponPageVO>` | 仅管理端 |
| GET | `/promotion/v2/coupons/{id}` | `queryCouponById` | 路径参数 `id:Long` | `CouponDetailVO` | 仅管理端 |
| PUT | `/promotion/v2/coupons/{id}/issue` | `beginIssue` | 路径参数 `id:Long`，请求体 `CouponIssueFormDTO` | `R<Void>`（开始发放） | 仅管理端 |
| PUT | `/promotion/v2/coupons/{id}/pause` | `pauseIssue` | 路径参数 `id:Long` | `R<Void>` | 仅管理端 |
| GET | `/promotion/v2/coupons/list` | `queryIssuingCoupons` | 无 | `List<CouponVO>` | 学员端 |
| DELETE | `/promotion/v2/coupons/{id}` | `deleteById` | 路径参数 `id:Long` | `R<Void>` | 仅管理端 |

`UserCouponController.java` —— 模块：用户优惠券（领取 / 核销）

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/promotion/v2/user-coupons/{couponId}/receive` | `receiveCoupon` | 路径参数 `couponId:Long` | `R<Void>` | 学员端 |
| POST | `/promotion/v2/user-coupons/{code}/exchange` | `exchangeCoupon` | 路径参数 `code:String` | `R<Void>` | 学员端 |
| GET | `/promotion/v2/user-coupons/page` | `queryMyCouponPage` | 查询参数 `UserCouponQuery{status,pageNo,pageSize}` | `PageDTO<CouponVO>` | 学员端 |
| POST | `/promotion/v2/user-coupons/available` | `findDiscountSolution` | 请求体 `List<OrderCourseDTO{id,cateId,price}>` | `List<CouponDiscountDTO>` | 学员端（确认订单页） |
| POST | `/promotion/v2/user-coupons/discount` | `queryDiscountDetailByOrder` | 请求体 `OrderCouponDTO{userCouponIds,courseList}` | `CouponDiscountDTO` | 学员端 |
| PUT | `/promotion/v2/user-coupons/use` | `writeOffCoupon` | 查询参数 `couponIds:List<Long>` | `R<Void>` | 内部调用（订单已支付） |
| PUT | `/promotion/v2/user-coupons/refund` | `refundCoupon` | 查询参数 `couponIds:List<Long>` | `R<Void>` | 内部调用（订单已退款） |
| GET | `/promotion/v2/user-coupons/rules` | `queryDiscountRules` | 查询参数 `couponIds:List<Long>` | `List<String>` | 内部调用 |

`ExchangeCodeController.java` —— 模块：兑换码

| GET | `/promotion/v2/codes/page` | `queryCodePage` | 查询参数 `CodeQuery{couponId,status,pageNo,pageSize}` | `PageDTO<ExchangeCodeVO>` | 仅管理端（兑换码在 `/{id}/issue` 时生成；原始盘点时尚无新建/导出接口） |

说明：`ExchangeCodeVO.id` 类型为 `Integer`（而非 `Long`），是第 4 节 ID 序列化规则中的少数例外之一。

### 2.12 tj-search (`/search`) — `tj-search\src\main\java\com\tjxt\tjsearch\Controller\`

`CourseController.java` —— 模块：课程搜索

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/search/v2/courses/portal` | `queryCoursesForPortal` | 查询参数 `CoursePageQuery{keyword,categoryIdLv1/Lv2/Lv3,free,status,type,beginTime,endTime,pageNo,pageSize}` | `PageDTO<CourseVO>`（含关键词高亮） | 学员端 |
| GET | `/search/v2/courses/name` | `queryCoursesIdByName` | 查询参数 `keyword:String` | `List<Long>`（`@Hidden`） | 内部调用 |
| POST | `/search/v2/courses/up` | `handleCoursesUp` | 查询参数 `courseIds:List<Long>` | `R<Void>`（索引修复上架） | 内部/管理端 |
| POST | `/search/v2/courses/down` | `handleCoursesDown` | 查询参数 `courseIds:List<Long>` | `R<Void>`（索引修复下架） | 内部/管理端 |

`InterestsController.java` —— 模块：学习兴趣

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| POST | `/search/v2/interests` | `saveMyInterests` | 查询参数 `interestedIds:List<Long>`（二级分类 ID 列表） | `R<Void>` | 学员端 |
| GET | `/search/v2/interests` | `queryMyInterests` | 无 | `List<CategoryBasicDTO>` | 学员端 |
| GET | `/search/v2/interests/{id}/courses` | `queryCourseByCateId` | 路径参数 `id:Long`（二级分类 ID） | `List<CourseVO>`（Top 10） | 学员端 |

`RecommendController.java` —— 模块：课程推荐

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/search/v2/recommend/best` | `queryBestTopN` | 无 | `List<CourseVO>`（按销量降序） | 学员端 |
| GET | `/search/v2/recommend/new` | `queryNewTopN` | 无 | `List<CourseVO>`（按发布时间降序） | 学员端 |
| GET | `/search/v2/recommend/free` | `queryFreeTopN` | 无 | `List<CourseVO>`（仅免费课，按销量降序） | 学员端 |

### 2.13 tj-data (`/data`) — `tj-data\src\main\java\com\tjxt\tjdata\Controller\`

`TodayDataController.java` —— 模块：数据看板 / 今日概况

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/data/v2/data/today` | `get` | 无 | `TodayDataVO{visits:Double,orderAmount:Double,orderNum:Integer,stuNewNum:Integer}` | 仅管理端 |
| PUT | `/data/v2/data/today/set` | `set` | 请求体 `TodayDataDTO{version,visits,orderAmount,orderNum,stuNewNum}` | `R<Void>` | 内部调用（数据写入） |

`BoardController.java` —— 模块：数据看板 / 趋势图表

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/data/v2/data/board` | `boardData` | 查询参数 `types:List<Integer>`（1 访问量，2 订单金额，3 订单笔数，4 新增学员，5 客单价，6 学员总数，7 日活用户，8 访客数，9 购买量） | `EchartsVO{xAxis:[AxisVO(type=category,data=近15日)],yAxis:[各指标对应AxisVO],series:[SerierVO(name="访问量 (次)",type=bar/line,data,max,min)]}` | 仅管理端 |
| PUT | `/data/v2/data/board/set` | `setiBoardData` | 请求体 `BoardDataSetDTO{version,type,data:List<Double>}` | `R<Void>` | 内部调用（数据写入） |

`Top10Controller.java` —— 模块：数据看板 / Top10 榜单

| 方法 | 路径 | 方法名 | 请求参数 | 响应结构 | 调用方 |
| --- | --- | --- | --- | --- | --- |
| GET | `/data/v2/data/top10` | `getTop10Data` | 无 | `Top10DataVO{hot:List<CourseInfo>(按newStuNum降序,≤10),hotSales:List<CourseInfo>(按orderAmount降序,≤10)}`、`CourseInfo{category,name,newStuNum,orderAmount}` | 仅管理端 |
| PUT | `/data/v2/data/top10/set` | `setTop10Data` | 请求体 `Top10DataSetDTO{version,data:[{category,name,newStuNum,orderAmount}]}` | `R<Void>` | 内部调用（数据写入） |

---

## 3. 登录与认证流程

来源：`tj-auth\...\Controller\AccountController.java`、`...\Service\Impl\AccountServiceImpl.java`、
`...\Constants\AuthConstants.java`、`tj-common\...\Constants\AuthConstants.java`、
`tj-common\...\Utils\CookieBuilder.java`、`docker\nacos\auth-service.yaml`。

1. **令牌签发接口** —— `POST /auth/v2/accounts/admin/login`（管理端）或 `POST /auth/v2/accounts/login`（学员端）。
   两者均接收 `LoginFormDTO{type:Integer (1 密码登录 / 2 短信验证码登录), username:String, cellPhone:String, password:String, rememberMe:Boolean=false}`，并统一经过 `AccountServiceImpl.login(dto, isStaff)`：通过 gRPC 调用 `user-service` 校验凭证，返回 `LoginUserDTO{userId,type,roleId,roleName}`。
   * 当 `isStaff=true`（管理端登录）时，还会限制仅员工类账号登录（`isStaff` 标志会透传给 `user-service`）。
2. **响应体格式** —— 返回一个**裸访问令牌字符串**，而不是 JSON 用户对象。经网关转发后结构为
   `{"code":200,"msg":"OK","data":"<jwt>","requestId":"..."}`。登录后需继续调用 `GET /user/v2/users/me`（`UserDetailVO`）获取用户信息，以及 `GET /auth/v2/menus/me` 获取菜单。
3. **刷新令牌 Cookie** —— `AccountServiceImpl.generateToken` 会写入**单个** `HttpOnly` Cookie（默认路径）：
   * 当 `roleId == 2`（硬编码的学员角色 ID）时名称为 `refresh`，否则为 `admin-refresh`；
   * 当 `rememberMe=true` 时 `maxAge = rememberMeTtl`（7 天），否则为 `-1`（会话级 Cookie）；
   * Cookie 值为刷新 JWT，写入前经 `CookieBuilder` 进行 URL 编码（`URLEncoder.encode`），刷新时由 `AccountController` 解码（`UriEncoder.decode`）—— 前端原样回传即可，切勿二次编码。
   * 令牌刷新：`GET /auth/v2/accounts/refresh`（携带 `refresh` Cookie）/ `GET /auth/v2/accounts/admin/refresh`（携带 `admin-refresh` Cookie）
     → 在响应体中返回新访问令牌，并轮换写入新的刷新 Cookie。刷新令牌包含 `tokenType=refresh` 声明，不能当作访问令牌使用。
   * 退出登录：`POST /auth/v2/accounts/logout` —— 删除 Redis 中的 JTI，并使两个刷新 Cookie 均过期。
   * 注意：由于学员端/管理端 Cookie 名称的区分依赖 `roleId==2`，如果某个管理员的 `roleId` 恰好为 2，或者学员账号通过管理端登录入口登录，将会拿到“不匹配”的 Cookie 名称——详见第 6 节。
4. **有效期与签名算法** —— 访问令牌 `30m`、刷新令牌 `7d`、“记住我” `7d`（见 `auth-service.yaml`）；使用 `classpath:keys/private_key.pem` 进行 RS256 签名，签发者为 `tj-auth`，网关通过 `GET /auth/v2/jwks`（每 10 分钟刷新一次，或配置本地 `public-key-path`）验签。
5. **验证码** —— 整个仓库中**不存在任何图形验证码**，仅提供短信验证码接口：
   `POST /user/v2/users/verify-code?phone=138...`（白名单接口，5 分钟有效期内复用同一验证码以实现限流）。
6. **注册与找回密码** —— 注册：`POST /user/v2/students/register`，请求体 `StudentFormDTO{cellPhone,password,code}`（白名单）；
   重置密码：`PUT /user/v2/students/password`，请求体 `StudentFormDTO`（白名单）；
   手机号可用性校验：`GET /user/v2/users/checkCellphone?cellphone=`（白名单）。
7. 后续所有受保护请求都必须携带 `authorization: <accessToken>` 请求头（裸令牌即可）。如需使用刷新令牌机制，请求必须携带 Cookie（`withCredentials: true`）；网关 CORS 已允许携带凭证。

---

## 4. Long / 雪花 ID 序列化契约

来源：`tj-common\...\Autoconfigure\Mvc\Fastjson2Config.java`、`...\Utils\DateUtils.java`、
`...\Autoconfigure\Mq\Fastjson2MessageConverter.java`。

* 唯一的 JSON 转换器为 `FastJsonHttpMessageConverter`，配置了 `config.setWriterFeatures(JSONWriter.Feature.BrowserCompatible)` —— 已**移除** `WriteLongAsString`（类内注释说明了原因）。
* 实际序列化行为（已在类 Javadoc 中基于 fastjson2 2.0.65 实测验证）：
  * **大于 `2^53-1`（9007199254740991）的 `Long` 值 → 序列化为 JSON 字符串**。本项目雪花 ID 量级约为 1.9e18，因此**所有实体 ID（课程/小节/题目/订单/userId）以及数值较大的 `Long` 统计值（如 `PageDTO.total`）均会以字符串形式返回，例如 `"1561895814668771330"`**。
  * 较小的 `Long`/`Integer` 值（如 `type`、`pages`、较小的 `total`）→ 序列化为普通 JSON 数字。
* 前端处理规范：将 `id`、`*Id`、`orderId`、`courseId`、`userId`、`mediaId`、`payOrderNo`、`refundOrderNo` 统一按 **`string | number`** 处理；比较或归一化时使用 `String(a) === String(b)`，回传后端时保持原值不变。切勿调用 `Number(id)`，否则会导致静默精度丢失（参见 Javadoc 中的“取舍”说明）。
* 已知例外：`ExchangeCodeVO.id` 为 `Integer`；`PointsBoardSeasonVO.id` 为 `Integer`；`IdAndNumDTO` / `CouponScopeVO` 中的 ID 均为 `Long`（超过安全整数范围时为字符串）。
* 支持通过 `@JSONField(serializeFeatures = JSONWriter.Feature.WriteLongAsString)` 进行字段级覆盖；当前仓库中无字段反向覆盖该行为。
* MQ 消息链路（`Fastjson2MessageConverter`）采用 fastjson2 默认配置（`Long` 保持数字类型）——与 HTTP 无关，但切勿将该假设照搬到 REST 接口层。
* 日期时间统一序列化为 `yyyy-MM-dd HH:mm:ss` 字符串，时区为 UTC+8。

---

## 5. 管理端看板 / 统计数据可用性评估

### 5.1 现有看板接口（`tj-data`，路由前缀 `/data`）

| 页面需求 | 接口 | 实际情况 |
| --- | --- | --- |
| 今日核心指标（访问量 / 订单金额 / 订单笔数 / 新增学员） | `GET /data/v2/data/today` | 读取 Redis 键 `DATA:TODAY:<v>`；若未写入任何数据，则返回**空 VO（各字段为 null/0）**，且不支持按日期查询。 |
| 近 15 日趋势图（适配 ECharts） | `GET /data/v2/data/board?types=1,2,3` | 读取 Redis Hash `DATA:BORAD:<v>`；X 轴固定为“近 15 日”（`AxisVO.last15Day()`）；指标名称与单位来自 `DataTypeEnum`（共 9 类）。 |
| 热门课程 Top10 / 畅销课程 Top10 | `GET /data/v2/data/top10` | 读取 Redis 键 `DATA:TOP10:<v>`；按 `newStuNum`（热门）与 `orderAmount`（畅销）分别排序并截断至前 10 条。`CourseInfo{category,name,newStuNum,orderAmount}` 不含 `courseId`，因此**列表项无法跳转至课程详情页**。 |

写入接口：`PUT /data/v2/data/{today,board,top10}/set`。`IBoardServiceImpl`、`ITodayDataServiceImpl`、
`ITop10ServiceImpl` 中**没有任何数据库访问、Mapper、Feign/gRPC 调用或 `@Scheduled` 定时任务** —— `tj-data` 只是纯粹的 Redis 读写门面。全局检索 `DATA:TOP10` / `DATA:TODAY` / `DATA:BORAD` 可确认，上述三个 `set` 接口是仅有的写入入口，因此今日统计数据依赖于**本仓库中并不存在的外部统计任务**（原项目由离线统计 / Canal 流水线灌入这些键；而当前 `docker/canal-adapter/application.yaml` 仅负责将 `tj_course` 同步至 ES）。
版本号细节：读取侧始终使用 `DataUtils.getVersion(1)` = `dayOfMonth % 1` = **0**，即实际读取的键名为 `DATA:TODAY:0`、`DATA:TOP10:0`、`DATA:BORAD:0`；写入接口虽然接收 `version` 参数，但读取时会忽略它——写入时请传 `version: 0`。

### 5.2 可从业务接口 / 数据表获取的真实统计

| 管理端组件 | 当前最优数据源 |
| --- | --- |
| 按状态统计课程数量（总数 / 已上架 / 已下架 / 待上架） | 无现成接口。`tj-course\Model\Vo\` 中虽定义了 `CourseStatisticsVO{totalNum,onSaleNum,offShelfNum,noSaleNum,finishedNum,recordNum,liveNum}`，但**没有任何接口返回它**。临时方案：调用 `GET /course/v2/courses/page?status=1|2|3|4&pageSize=1` 并读取 `PageDTO.total`。（注：2026-12 已新增 `/course/v2/courses/stats`，见文末增量小节） |
| 单门课程经营数据（报名数 / 退款数 / 实付金额） | `GET /trade/v2/order-details/purchaseInfo?courseId=` → `CoursePurchaseInfoDTO{enrollNum,refundNum,realPayAmount}`；也可通过 `/course/v2/courses/baseInfo/{id}` 的 `CourseBaseInfoVO{enrollNum,studyNum,refundNum,realPayAmount}` 获取。 |
| 课程学习人数 | `GET /learning/v2/lessons/{courseId}/count` → `Integer` 学习人数。 |
| 教师工作量（授课数 + 出题数） | `GET /course/v2/course/infoByTeacherIds?teacherIds=1,2` 与 `GET /exam/v2/questions/numOfTeacher?ids=1,2`。 |
| 课程报名人数 / 学员报课数 | `GET /trade/v2/order-details/enrollNum?courseIdList=...`、`GET /trade/v2/order-details/enrollCourse?studentIds=...`。 |
| 课程评价汇总（均分 / 总数 / 好评率） | `GET /course/v2/evaluations/summary?courseId=`。 |
| 优惠券投放进度（已发 / 已用 / 总量） | `GET /promotion/v2/coupons/page` → `CouponPageVO{issueNum,usedNum,totalNum,status}`。 |
| 订单 / 退款待办积压 | `GET /trade/v2/order-details/page?status=&refundStatus=` 与 `GET /trade/v2/refund-apply/page?refundStatus=1`（另附 `/refund-apply/next`）。 |
| 学员名册 / 人均报课数 | `GET /user/v2/students/page` → `StudentPageVo.courseAmount`。 |
| 未读消息数（仅限当前用户） | `GET /message/v2/inboxes/unread-count`（当前登录用户）。 |

### 5.3 暂无数据源的统计需求

目前全库没有任何基于真实业务表的营收/时间序列聚合接口（无任何 SQL `GROUP BY` 统计接口），也不支持自定义日期范围统计、转化漏斗/留存分析、单课趋势及数据导出。若后续需要补建查询层，`db\schema.sql` 中已有以下基础表可供聚合：`order` / `order_detail` / `refund_apply`（L2390/2432/2484）、
`course` / `course_draft`（L683/1108）、`learning_lesson` / `learning_record`（L2735/2753）、
`coupon` / `user_coupon`（L2834/2889）、`user` / `user_detail`（L2541/2599）、`login_record`（L34）、
`exam_record`（L1756）、`likes` / `collect_record`（L2908/2922）。

---

## 6. 缺口清单 —— 尚无可用后端接口的管理端能力

以下逐项说明现状及缺失点（均已对照上文源码文件核实）。

1. **菜单 / 角色 / 权限管理接口无法访问（固定 403）。**
   `MenuController`、`PrivilegeController`、`RoleController` 实现均已完整，但除 `GET /auth/v2/menus/me` 外，其余接口全部要求 `hasAuthority('menu:*'|'privilege:*'|'role:*')`；而整个代码库中实际授予的权限标识只有 `ROLE_*`（`tj-common\...\Utils\RoleUtils.java` 是网关、认证服务与 SDK 共用的唯一映射入口）。管理端前端调用这些接口均会收到 HTTP 403。后端需补充授予对应权限标识或放宽注解；前端切勿在未同步后端团队的情况下静默隐藏相关页面。
2. **账号 ↔ 角色绑定无独立接口。** 虽然存在 `account_role` 表和 `IAccountRoleService`，但没有任何 Controller 暴露角色绑定接口。为员工分配角色目前只能通过 `PUT /user/v2/users/{id}` 在 `UserDTO` 中传入 `roleId` 间接完成。
3. **缺少课程审核 / 审批工作流。** 当前仅有 `upShelf` / `downShelf` / `checkBeforeUpShelf`（以及 `DELETE delete/{id}`），没有审核通过/驳回接口、无审核人、无审核意见字段、无“待审核”队列，也无版本历史。
4. **缺少课程状态统计接口。** `CourseStatisticsVO` 为未被引用的死代码（见第 5.2 节；2026-12 增量更新已补齐 `/course/v2/courses/stats`）。
5. **缺少跨用户学习进度查询。** `tj-learning` 仅暴露“我的”学习数据（`/v2/lessons/page`、`/v2/lessons/now`、`/v2/learning-records/course/{courseId}`），没有管理端接口可用于查询某位学员的课程与进度，或查看某门课程下所有学员的学习进度。
6. **考试模块缺少试卷配置 CRUD 与跨用户考试记录。** `tj-exam` 仅提供题库 CRUD 和学员端作答接口（`/v2/exams*` 全部面向“我的”记录，身份来自令牌，无 `userId` 参数）；缺少按课程/学员查询考试记录、题目批量导入以及考试审核等接口。（注：2026-12 已新增主观题批阅相关接口，见文末增量小节）
7. **公告（`public_notice`）无 CRUD 接口。** 表 `public_notice` 与 `IPublicNoticeService` 仅在 `UserInboxServiceImpl` / `NoticeTaskServiceImpl` 内部使用，没有 Controller 用于创建、查询或编辑公告；`notice_task` 也没有“立即发送/立即发布”接口（仅支持按 `pushTime` 定时触发，且调度执行不在本仓库中）。
8. **优惠券不支持定向发放给指定用户。** `PUT /promotion/v2/coupons/{id}/issue` 仅开启发放活动，用户必须自行领取（`/promotion/v2/user-coupons/{couponId}/receive`）或凭兑换码兑换。原清单中无创建/导出兑换码接口（仅有分页查询 `/promotion/v2/codes/page`），也不支持向指定用户发券。（注：2026-12 已新增 `/promotion/v2/codes/export` 兑换码导出接口）
9. **订单管理缺少主订单维度的管理端列表。** 仅能通过 `/trade/v2/order-details/page`（`OrderDetailPageVO`）查询子订单明细；`OrderController` 的 `/v2/orders/page` 严格限定为“我的订单”。因此主订单头信息、主订单总额以及已支付/已关闭汇总数据需从子订单视图反推拼装。
10. **退款流程仅有审批，缺少执行重试与补偿能力。** 管理端没有重试失败退款、人工强制置为成功或主动向渠道查单的接口；`PUT /trade/v2/refund-apply/approval` 是唯一能推进状态的接口。虽然存在底层渠道调用接口 `POST /pay/v2/refund-orders`，但其参数为 `{bizOrderNo,bizRefundOrderNo,refundAmount}`，仅面向内部服务调用。
11. **管理端接口未对学员角色做服务端隔离**（见第 1.4 节）：学员账号可直接调用课程编排、创建用户、发放优惠券、退款审批、子订单查询等管理接口。管理端前端必须在客户端自行做好角色隔离。
12. **刷新 Cookie 名称存在不对称隐患。** `AccountServiceImpl.generateToken` 基于硬编码的 `roleId == 2` 决定写入 `refresh` 还是 `admin-refresh`，而刷新接口却与 Cookie 名称强绑定。使用非学员角色登录管理端时可以正常工作（写入 `admin-refresh`），但若任意 `roleId == 2` 的账号在管理端登录，则只会收到 `refresh`，后续调用 `GET /auth/v2/accounts/admin/refresh` 将始终返回 400“登录超时”。建议以后端实际下发的 Cookie 名称为准。
13. **无图形验证码**；仅提供短信验证码接口。除 5 分钟内复用验证码外，没有额外的登录限流保护。
14. **短信与通知缺少可观测性。** 没有接口可用于查询发送日志、投递状态或失败重试记录（虽然存在 `user_inbox`、`notice_task_target`、`public_notice` 表，但 `UserInboxController` 仅面向单用户自身）。
15. **积分、签到与赛季对学员仅只读，缺少管理端配置。** `points_board`、`points_board_season`、`points_record` 均无管理端 CRUD（无法新建赛季、手工调分或触发榜单快照任务；此外 `tj-remark` 的 `LikedTimesCheckJob` 是 PowerJob 任务处理器，而非 HTTP 接口）。
16. **缺少教师结算/财务分账、数据导出与操作日志能力。** 无分账/结算接口、无 Excel/CSV 导出（2026-12 已补齐兑换码 CSV 导出）、无管理端操作日志查询，也无门户 Banner/首页配置接口（门户首页推荐流直接走 `/search/v2/recommend/{best|new|free}` 且 TopN 数量写死）。
17. **路径前缀例外：** `TJ_Project_Api` 下全部 56 个 `@RestController` 类中，除 `NotifyController`（同时映射 `/notify` 与 `/v2/notify`）外，其余均以 `/v2/...` 作为基础路径。已通过全局检索所有 `@RestController` + `@RequestMapping` 验证。
18. **过时的白名单条目：** 网关中的 `/auth/v2/key` 以及认证服务中的 `/v2/key/ecdsa/**`、`/v2/key/sha3/hash` 均指向不存在的接口——`TJ_Project_Api` 中并不存在 `KeyController`。


---

## 2026-12 增量接口与权限更新

以下接口与权限码已在 `TJ_Project_Api` 落地并接入管理端（与上文原始清单互补）：

| 服务 | 方法与网关路径 | 权限码 / 角色 | 说明 |
| :--- | :--- | :--- | :--- |
| `tj-exam` | `GET /exam/v2/exams/reviews/page` | `exam:review` | 主观题待批阅 / 已批阅分页 |
| `tj-exam` | `GET /exam/v2/exams/reviews/{recordId}` | `exam:review` | 主观题批阅详情 |
| `tj-exam` | `POST /exam/v2/exams/reviews/{recordId}` | `exam:review` | 提交批阅（CAS 并发保护 + 事务后异步站内信） |
| `tj-exam` | `POST /exam/v2/exams/reviews/{recordId}/ai-suggest` | `exam:review` | 主观题 AI 建议分（走 `aigc-service` gRPC） |
| `tj-exam` | `GET /exam/v2/questions/checkName?name=...&id=...` | 已登录 | 新增可选 `id` 参数排除自身；返回 `true`=可用、`false`=已存在 |
| `tj-course` | `GET /course/v2/courses/stats` | `course:view` | 课程四态统计卡片汇总 |
| `tj-course` | 课程/分类写接口 | `course:manage` | 已全面收口至 `course:view` / `course:manage`（分类写保留 `STAFF` 限制） |
| `tj-trade` | `GET /trade/v2/order-details/stats` | `order:view` | 订单各状态金额汇总统计卡片（单位：分） |
| `tj-trade` | 订单查询 / 退款审批 | `order:view` / `refund:manage` | 取代原粗粒度 `hasRole('ADMIN')` |
| `tj-promotion` | `GET /promotion/v2/codes/export` | `promotion:manage` | 导出优惠券兑换码 CSV（UTF-8 BOM，上限 100,000 行） |
| `tj-media` | `DELETE /media/v2/medias` / `/{mediaId}` | 员工归属校验 | 删除前补齐 `courseClient.mediaUserInfo` 课程引用校验，任一被引用拒绝删除 |
| `tj-learning` | `GET /learning/v2/admin/notes/page` & `/{id}` | `learning:manage` | `NoteAdminVO` 补齐 `usedTimes`（采集数）与 `likedTimes`（点赞数） |
