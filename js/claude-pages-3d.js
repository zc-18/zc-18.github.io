// 每次只下载当前页面的模型。Three.js 与运行时由 ES 模块缓存跨页共享。
export async function loadGuide(kind) {
  switch (kind) {
    case 'categories': return (await import('./claude-pages-categories.js')).buildCategoriesScene;
    case 'archives': return (await import('./claude-pages-archives.js')).buildArchivesScene;
    case 'tags': return (await import('./claude-pages-tags.js')).buildTagsScene;
    default: throw new Error('Unknown 3D guide');
  }
}
