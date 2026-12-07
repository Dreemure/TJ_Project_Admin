/**
 * 媒资接口（tj-media，网关前缀 `/media`）。
 *
 * 对应后端（`docs/api-controllers.md` §2.4）：
 *   - `MediaController` `/v2/medias/**` —— 媒资分页 / 登记 / 删除 / 上传签名 / 预览签名
 *   - `FileController`  `/v2/files/**`  —— 通用文件上传（multipart），本页上传的落地通道
 *
 * 与老项目 `tj-admin/src/api/media.js` 的差异（老前缀 `/ms` 是旧网关写法，照抄必定 404）：
 *   1. 路径换成 `/media/v2/...`，删除的路径参数后端叫 `mediaId`；
 *   2. 老列表参数只用到 `pageSize / pageNo / sortBy / isAsc`，这四个都是 `PageQuery` 的字段，
 *      后端认，保留；**没有「按课程筛选媒资」的接口** —— 业务字段后端 `MediaQuery` 只有 `name`，
 *      课程↔媒资的关系只有内部接口 `GET /course/v2/course/media/useInfo`（internal audience，
 *      返回 `MediaQuoteDTO{mediaId,quoteNum}`，用来填 `MediaVO.useTimes`），管理端页面用不上。
 *      所以页面不做课程筛选：臆造一个 `courseId` 参数会被 Spring 静默忽略，表现为「筛选无效」；
 *   3. 老项目靠腾讯云点播 SDK（`vod-js-sdk-v6` 的 `TcVod` 上传、CDN 全局 `TCPlayer` 播放）完成上传与预览，
 *      本项目**禁止新增依赖**、也不允许用 CDN 全局变量，因此：
 *      - 上传改为「先 `POST /media/v2/files` 传文件，再 `POST /media/v2/medias` 登记成媒资」（见 `uploadFile`）；
 *      - 预览只能用原生 `<video>` 播 `VideoPlayVO.mediaUrl`，`signature` 是给 TCPlayer 用的，用不上。
 */
import { MEDIA_API_PREFIX } from '@/api/prefix'
import type { ApiResponse, Id, PageDTO, PageQuery } from '@/api/types'
import { TOKEN_NAME } from '@/config/global'
import request from '@/utils/request'
import { buildProof } from '@/utils/sign'

// ============================================================
//  类型（字段逐个对齐后端 VO / DTO，不做"更好听"的重命名）
// ============================================================

/** 媒资分页查询，对应后端 `MediaQuery extends PageQuery`（业务字段只有 `name`） */
export interface MediaQuery extends PageQuery {
  /** 视频名称，模糊匹配 */
  name?: string
}

/** 媒资列表行，对应后端 `MediaVO` */
export interface MediaVO {
  id: Id
  /** 文件名（老项目表格里显示成"名称 + .mp4"，文件名本身后端已带扩展名） */
  filename?: string
  /** 封面图，腾讯云点播转码时生成；走文件接口上传的媒资可能为空 */
  coverUrl?: string
  /** 视频时长，单位**秒**（后端是 `Float`） */
  duration?: number
  /** 文件大小，单位**字节**（后端是 `Long`），展示时换算成 MB */
  size?: number
  /** 当前被课程引用次数；> 0 时后端不允许删除 */
  useTimes?: number
  /** 状态（后端字段，老项目表格没展示，这里也不展示，仅保留类型） */
  status?: number
  createTime?: string
  /** 上传人名字（后端给的是名字，不是 id） */
  creater?: string
}

/**
 * 媒资上传结果，对应后端 `MediaUploadResultDTO{fileId,mediaUrl,coverUrl}`（`POST /media/v2/medias` 的请求体）。
 *
 * ⚠️ `filename` 不在文档列出的三个字段里，但 `MediaVO.filename` 总得有来源，老项目也确实传了它。
 * 这里保留为可选字段：后端若未声明该字段，Spring 会直接忽略（不会报错），
 * 名称最终由后端从 `mediaUrl` / 点播文件信息里取。
 */
export interface MediaUploadResultDTO {
  /** 点播/文件服务返回的文件 id（后端是 `String`，雪花号直接 `String(id)`） */
  fileId: string
  /** 可播放的媒资地址 */
  mediaUrl: string
  /** 封面地址；走文件接口上传时没有封面，VOD 转码会自己生成，取不到就不传 */
  coverUrl?: string
  /** 视频名称，见上方说明 */
  filename?: string
}

/** 媒资记录，对应后端 `MediaDTO`（`POST /media/v2/medias` 的返回） */
export interface MediaDTO {
  id: Id
  filename?: string
  duration?: number
  size?: number
}

/** 文件信息，对应后端 `FileDTO`（`POST /media/v2/files` 的返回） */
export interface FileDTO {
  id: Id
  filename?: string
  /** 文件可访问地址；上传后要拿它当 `MediaUploadResultDTO.mediaUrl` */
  path?: string
}

/** 视频播放信息，对应后端 `VideoPlayVO`（预览/播放签名接口的返回） */
export interface VideoPlayVO {
  /** 腾讯云点播 fileId */
  fileId?: string
  /** 点播播放签名（`psign`），只有 TCPlayer 用得上 */
  signature?: string
  /** 媒资地址 */
  mediaUrl?: string
}

// ============================================================
//  接口
// ============================================================

/**
 * 媒资分页（管理端媒资库列表）。
 *
 * 后端：`GET /media/v2/medias`，query 为 `MediaQuery{name,pageNo,pageSize,sortBy,isAsc}`，
 * 返回 `PageDTO<MediaVO>`，admin-only。
 * 排序由后端做：`sortBy` 传列名（`useTimes` / `createTime`，老项目默认 `id`），
 * `isAsc` 传升降序 —— 老项目表格写了 `sortable="custom"` 却没把排序传给后端，这里补上。
 */
export function getMediaPage(params: MediaQuery): Promise<ApiResponse<PageDTO<MediaVO>>> {
  return request.get(`${MEDIA_API_PREFIX}/v2/medias`, { params })
}

/**
 * 登记媒资（点播/文件上传完成之后调它，把文件变成媒资记录）。
 *
 * 后端：`POST /media/v2/medias`，body 为 `MediaUploadResultDTO{fileId,mediaUrl,coverUrl}`，
 * 返回 `MediaDTO{id,filename,duration,size}`，admin-only。
 * 时长/大小由后端探测（DTO 里没有这两个字段），前端不要自己算完传过去。
 */
export function saveMedia(data: MediaUploadResultDTO): Promise<ApiResponse<MediaDTO>> {
  return request.post(`${MEDIA_API_PREFIX}/v2/medias`, data)
}

/**
 * 删除单个媒资。
 *
 * 后端：`DELETE /media/v2/medias/{mediaId}`，返回 `R<Void>`，admin-only。
 * `mediaId` 原样透传（雪花号是字符串，**不能** `Number()` 转，会精度丢失）。
 */
export function deleteMedia(mediaId: Id): Promise<ApiResponse<void>> {
  return request.delete(`${MEDIA_API_PREFIX}/v2/medias/${mediaId}`)
}

/**
 * 批量删除媒资。
 *
 * 后端：`DELETE /media/v2/medias`，query `ids:List<Long>`，返回 `R<Void>`，admin-only。
 * `ids` 用**逗号分隔**传（Spring 的转换服务按逗号切分成 `List<Long>`）；
 * axios 默认的 `ids[]=1&ids[]=2` 后端绑不上。
 *
 * 老项目 `deleteMediaAll` 定义了但页面从未调用（批量按钮是注释掉的），
 * 这里同样只声明不使用，页面上的删除一律走 {@link deleteMedia}。
 */
export function deleteMedias(ids: Id[]): Promise<ApiResponse<void>> {
  return request.delete(`${MEDIA_API_PREFIX}/v2/medias`, {
    params: { ids: ids.map(String).join(',') },
  })
}

/**
 * 获取腾讯云点播**上传签名**。
 *
 * 后端：`GET /media/v2/medias/signature/upload`，返回 `R<String>`（点播上传签名），admin-only。
 *
 * ⚠️ 页面**不调用**这个接口：老项目把它喂给 `vod-js-sdk-v6` 的
 * `new TcVod({ getSignature })`，由 SDK 用签名分片直传点播；本项目不引入该依赖
 * （禁止新增 npm 依赖，也不允许 CDN 全局变量），拿到签名也没有客户端能消费。
 * 上传因此退化成后端文件接口直传（见 {@link uploadFile}），这里保留声明以便日后接入 SDK。
 */
export function getUploadSignature(): Promise<ApiResponse<string>> {
  return request.get(`${MEDIA_API_PREFIX}/v2/medias/signature/upload`)
}

/**
 * 获取**预览**签名（预览弹层用）。
 *
 * 后端：`GET /media/v2/medias/signature/preview?mediaId=...`，返回 `VideoPlayVO{fileId,signature,mediaUrl}`，
 * admin-only。`mediaId` 走 query 且原样透传。
 *
 * 老项目拿它初始化腾讯云 `TCPlayer`（CDN 全局变量，appID 写死在组件里）；
 * 本项目只能用原生 `<video>` 播 `mediaUrl`，`fileId`/`signature` 仅作展示与排查。
 */
export function getPreviewSignature(mediaId: Id): Promise<ApiResponse<VideoPlayVO>> {
  return request.get(`${MEDIA_API_PREFIX}/v2/medias/signature/preview`, { params: { mediaId } })
}

// ============================================================
//  上传（multipart）
// ============================================================

/** {@link uploadFile} 的句柄：`promise` 交给 el-upload，`abort` 给「上传中」列表的取消按钮 */
export interface UploadFileHandle {
  promise: Promise<FileDTO>
  /** 真实中断传输（不是只把行从界面上摘掉） */
  abort: () => void
}

/**
 * 上传文件到后端文件服务。
 *
 * 后端：`POST /media/v2/files`，`multipart/form-data`，字段名必须是 `file`，
 * 返回 `R<FileDTO>`，`FileDTO{id,filename,path}`，admin-only。
 * 拿到 `FileDTO` 后还要调 {@link saveMedia} 才会出现在媒资列表里。
 *
 * 为什么不走 `@/utils/request`（共享 axios 实例）：
 *   1. 请求拦截器无条件把 `Content-Type` 设成 `application/json`，而 axios 默认的
 *      `transformRequest` 一旦看到 JSON 头就会把 `FormData` 序列化成 JSON 字符串
 *      （`JSON.stringify(formDataToJSON(data))`），multipart 报文根本发不出去；
 *   2. 「上传中」列表需要真实取消：被 `abort()` 的请求在共享实例里会走响应拦截器的网络错误分支，
 *      用户点了「取消」反而看到「网络异常，请检查后端服务是否已启动」。
 *
 * 所以这里用原生 XHR 自己发，并且：
 *   - 鉴权头与 `utils/request.ts` 同源（sessionStorage 里的 `adminToken`，裸 token，不加 `Bearer`）；
 *   - DPoP 证明与共享实例一致：先 `buildProof` 再发送，生成失败只降级为不带 DPoP 头；
 *   - `baseURL` 直接取共享实例上的配置，不再抄一份 `@/config/proxy` 的环境判断；
 *   - **不设超时**（大文件传几分钟正常，共享实例是 8s，会把上传掐断）。
 *
 * 失败时 reject 一个 `Error`：这条链路没经过 axios 拦截器，**错误提示由调用方负责**。
 *
 * @param file 待上传文件（el-upload 的 `UploadRawFile` 也是 `File`）
 * @param onProgress 上传进度回调，参数是 0-100 的整数
 */
export function uploadFile(file: File, onProgress?: (percent: number) => void): UploadFileHandle {
  const xhr = new XMLHttpRequest()

  const promise = new Promise<FileDTO>((resolve, reject) => {
    xhr.open('POST', `${request.defaults.baseURL ?? ''}${MEDIA_API_PREFIX}/v2/files`)
    xhr.withCredentials = true

    const token = sessionStorage.getItem(TOKEN_NAME)
    if (token) xhr.setRequestHeader('authorization', token)
    // ⚠️ 不能手写 Content-Type：multipart 的 boundary 必须由浏览器生成

    if (onProgress) {
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
      })
    }

    xhr.addEventListener('load', () => {
      const body = safeJson(xhr.responseText)

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(readMessage(body) ?? `上传失败（HTTP ${xhr.status}）`))
        return
      }

      const envelope = asEnvelope(body)
      if (envelope && envelope.code !== 200) {
        reject(new Error(readMessage(body) ?? `上传失败（错误码：${envelope.code}）`))
        return
      }

      const uploaded = parseFileDTO(body)
      if (!uploaded) {
        reject(new Error('上传接口返回的文件信息无法识别'))
        return
      }
      resolve(uploaded)
    })

    xhr.addEventListener('error', () => reject(new Error('网络异常，请检查后端服务是否已启动')))
    // 用户点「取消」走这里；页面按任务状态判断，不会把这句提示出来
    xhr.addEventListener('abort', () => reject(new Error('已取消上传')))

    const form = new FormData()
    form.append('file', file)

    // 与共享实例的拦截器一致：先挂 DPoP 证明再发送；证明生成失败只降级为不带 DPoP 头，
    // 不阻断上传（后端启用 DPoP 后缺头会被 401，错误照常走上面的 load 分支提示）。
    // 走原生 XHR 是因为 multipart 的 boundary 与「上传中」的真实取消，见函数头注释。
    let aborted = false
    xhr.addEventListener('abort', () => {
      aborted = true
    })
    void buildProof('POST', `${MEDIA_API_PREFIX}/v2/files`, token ?? undefined)
      .then((proof) => {
        xhr.setRequestHeader('DPoP', proof)
      })
      .catch((error) => {
        console.warn('[DPoP] 上传请求证据生成失败，本次请求将不带 DPoP 头发送', error)
      })
      .finally(() => {
        if (!aborted) xhr.send(form)
      })
  })

  return { promise, abort: () => xhr.abort() }
}

// ============================================================
//  响应解析小工具（只服务上面的 XHR 上传）
// ============================================================

/** 网关返回体不一定是 JSON（nginx 的 HTML 错误页、空 body），解析不了就当"没有 body" */
function safeJson(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** 统一响应壳 `{code,msg,data}`；不是壳（少数接口直接返回数据体）就返回 null */
function asEnvelope(value: unknown): { code: number; msg?: string; data?: unknown } | null {
  if (typeof value !== 'object' || value === null) return null
  const record = value as { code?: unknown; msg?: unknown; data?: unknown }
  if (typeof record.code !== 'number') return null
  return {
    code: record.code,
    msg: typeof record.msg === 'string' ? record.msg : undefined,
    data: record.data,
  }
}

/** 取错误文案（壳内和裸对象都试一遍），拿不到返回 null 由调用方兜底 */
function readMessage(value: unknown): string | null {
  const envelope = asEnvelope(value)
  const msg = envelope ? envelope.msg : (value as { msg?: unknown } | null)?.msg
  return typeof msg === 'string' && msg ? msg : null
}

/** 从上传响应里挑出 `FileDTO`；缺 `id` 说明返回的不是文件信息，返回 null */
function parseFileDTO(value: unknown): FileDTO | null {
  const envelope = asEnvelope(value)
  const payload: unknown = envelope ? envelope.data : value
  if (typeof payload !== 'object' || payload === null) return null

  const record = payload as { id?: unknown; filename?: unknown; path?: unknown }
  if (typeof record.id !== 'number' && typeof record.id !== 'string') return null

  return {
    id: record.id,
    filename: typeof record.filename === 'string' ? record.filename : undefined,
    path: typeof record.path === 'string' ? record.path : undefined,
  }
}
