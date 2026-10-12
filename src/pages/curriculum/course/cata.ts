/**
 * 课程目录（章 / 小节 / 阶段考试）的纯函数工具。
 *
 * 向导的第 2、3、4 步都要处理同一份 `CataVO` 树，且都要做「本地副本 → 提交 DTO」的转换，
 * 所以抽到这里，避免三个步骤组件各写一份、各自漂移。
 */
import type { CataSaveDTO, CataVO } from '@/api/course'
import type { Id } from '@/api/types'

/** Map 的键统一用字符串：id 可能是雪花号字符串，也可能是小数字，混用会查不到 */
export function cataKey(id: Id | null | undefined): string {
  return id === null || id === undefined ? '' : String(id)
}

/** 后端数据 → 本地可编辑副本：只拷贝页面会用到的字段，并补上 `isEdit` 等 UI 状态默认值 */
export function cloneCata(source: CataVO): CataVO {
  return {
    id: source.id ?? null,
    index: source.index ?? null,
    name: source.name ?? '',
    type: source.type ?? 1,
    mediaDuration: source.mediaDuration ?? 0,
    mediaName: source.mediaName ?? '',
    mediaId: source.mediaId ?? null,
    trailer: source.trailer === true,
    subjectNum: source.subjectNum ?? 0,
    totalScore: source.totalScore ?? 0,
    canUpdate: source.canUpdate ?? true,
    maxIndexOnShelf: source.maxIndexOnShelf ?? 0,
    maxSectionIndexOnShelf: source.maxSectionIndexOnShelf ?? 0,
    isEdit: false,
    sections: (source.sections ?? []).map(cloneCata),
  }
}

/** 新建一个空白章（老项目的默认名就是"章名称"） */
export function createChapter(seq: number): CataVO {
  return {
    id: null,
    // 后端还没返回 id 时用前端自定义标识区分章（老项目同样用 subId）
    subId: `010${seq}`,
    index: seq,
    name: '章名称',
    type: 1,
    sections: [],
    canUpdate: true,
    isEdit: false,
    maxIndexOnShelf: 0,
    maxSectionIndexOnShelf: 0,
  }
}

/** 新建一个空白小节（老项目的默认名就是"小节名称"） */
export function createSection(seq: number): CataVO {
  return {
    id: null,
    subId: seq,
    index: null,
    name: '小节名称',
    type: 2,
    canUpdate: true,
    isEdit: false,
  }
}

/** 本地对象 → 后端 DTO：剔掉 `subId` / `isEdit` / 媒体字段等这一步不该提交的内容 */
export function toCataSaveDTO(source: CataVO): CataSaveDTO {
  return {
    id: source.id ?? null,
    type: source.type ?? 1,
    name: source.name ?? '',
    index: source.index ?? null,
    sections: (source.sections ?? []).map(toCataSaveDTO),
  }
}
