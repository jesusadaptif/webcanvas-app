import React, { createContext, useCallback, useContext, useState } from 'react';

export type AppLang = 'en' | 'es';

const LANG_STORAGE_KEY = 'webcanvas_lang';

const TRANSLATIONS = {
  en: {
    // TopHeader
    addWeb: 'Add Web',
    share: 'Share',
    copied: 'Copied!',
    searchPlaceholder: 'Search pages & comments (Ctrl+K)',
    toggleThemeDark: 'Switch canvas to dark mode',
    toggleThemeLight: 'Switch canvas to light mode',
    profileTitle: 'Change your collaborator name and color',
    notificationsTitle: 'Mention notifications',
    // Left Sidebar
    pages: 'Pages',
    projects: 'Projects',
    new: 'New',
    noPages: 'No pages in this project.',
    arrangeGrid: 'Arrange in grid',
    restoreOrder: 'Restore order',
    deletePage: 'Delete page',
    searchProject: 'Search project...',
    goToId: 'Go to project ID...',
    go: 'Go',
    pageSingular: 'page',
    pagePlural: 'pages',
    openCount: 'open',
    deleteProject: 'Delete project',
    currentProject: 'Current project',
    // Right Sidebar (Comments)
    searchComments: 'Search comments...',
    filterComments: 'Filter & sort comments',
    sortByDate: 'Sort by date',
    sortByReplies: 'Sort by replies',
    showResolved: 'Show resolved comments',
    onlyMyThreads: 'Only your threads',
    onlyCurrentPage: 'Only current page',
    noCommentsResolved: 'No matching comments.',
    noCommentsPending: 'No open comments.',
    freeCanvas: 'Free canvas',
    replySingular: 'reply',
    replyPlural: 'replies',
    markResolved: 'Mark as resolved',
    reopenComment: 'Reopen comment',
    deleteComment: 'Delete comment',
    collapseComments: 'Collapse comments panel',
    // Bottom Toolbar
    toolSelect: 'Move / Select (V)',
    toolHand: 'Hand / Pan canvas (H or Space)',
    toolComment: 'Comment on web (C)',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    fitScreen: 'Fit all to screen',
    groupSelected: 'Group',
    // Group / Paired views
    ungroup: 'Ungroup',
    separate: 'Separate',
    join: 'Join',
    viewsCount: 'views',
    pagesCount: 'pages',
    changeGroupColor: 'Change group color',
    ungroupTooltip: 'Ungroup and restore pages to their original positions',
    // Minimap
    map: 'Map',
    showMap: 'Show canvas minimap',
    hideMap: 'Hide minimap',
    mapDragHint: 'Canvas minimap (click or drag to navigate)',
    // Frame bar & actions
    back: 'Back',
    forward: 'Forward',
    reload: 'Reload page',
    backMobile: 'Back (Mobile)',
    forwardMobile: 'Forward (Mobile)',
    reloadMobile: 'Reload Mobile',
    quickSizeTitle: 'Change screen size',
    quickMobileSizeTitle: 'Change Mobile size',
    duplicateAs: 'Duplicate as',
    duplicateFrameTitle: 'Duplicate frame at another resolution',
    fullPageExpand: 'View full loaded page (expand height)',
    fullPageRestore: 'Restore previous height',
    fullPageMobileExpand: 'View full Mobile page (expand height)',
    fullPageMobileRestore: 'Restore previous Mobile height',
    exportDesktopPng: 'Export Desktop view as PNG',
    exportMobilePng: 'Export Mobile view as PNG',
    exportCurrentView: 'Current view (PNG)',
    exportFullPage: 'Full page (PNG)',
    separateViewsTooltip: 'Separate Desktop and Mobile views',
    joinViewsTooltip: 'Join Desktop and Mobile views',
    embedBlockedTooltip: 'If the site blocks preview, show empty state / upload screenshot',
    hideMobileView: 'Hide Mobile view',
    deleteFrame: 'Delete frame',
    resizeTooltip: 'Drag to resize',
    commentPlaceholder: 'Write a comment... (use @ to mention)',
    replyPlaceholder: 'Reply... (use @ to mention)',
    publish: 'Post',
    close: 'Close',
    // Frame empty state
    embedBlockedTitle: 'This site blocks canvas preview',
    embedBlockedDesc: 'Due to site security policies (X-Frame-Options), it cannot be embedded directly.',
    uploadScreenshot: 'Upload screenshot',
    openWeb: 'Open site',
    // Context menu
    addCommentHere: 'Add comment here',
    includeMobileView: 'Include Mobile view',
    duplicatePage: 'Duplicate page',
    duplicatePages: 'Duplicate pages',
    reloadPages: 'Reload pages',
    copyToProject: 'Copy to project',
    copyGroup: 'Copy group',
    openNewTab: 'Open in new tab',
    deletePages: 'Delete pages',
    selectedPages: 'pages selected',
    // AddFrameModal
    addWebTitle: 'Add Web Page',
    urlLabel: 'Website URL',
    pageNameLabel: 'Page name (optional)',
    viewsToCreate: 'Views to create',
    viewsHelper: 'Check only the versions you want to create. Mobile is not added automatically.',
    cancel: 'Cancel',
    analyzing: 'Analyzing…',
    addPageBtn: 'Add Page',
    // QuickSearchModal
    searchModalPlaceholder: 'Search pages, URLs, comments, or authors...',
    noSearchResults: 'No pages or comments found for',
    commentsSection: 'Comments',
    // ShortcutsModal
    shortcutsTitle: 'Keyboard shortcuts & navigation',
    // WelcomeIdentityModal
    profileTitleModal: 'Collaborator profile',
    yourName: 'Your name',
    avatarColor: 'Avatar color',
    saveProfile: 'Save',
    // Toast
    goToProject: 'Go to project',
  },
  es: {
    // TopHeader
    addWeb: 'Agregar Web',
    share: 'Compartir',
    copied: '¡Copiado!',
    searchPlaceholder: 'Buscar páginas y comentarios (Ctrl+K)',
    toggleThemeDark: 'Cambiar fondo del canvas a modo oscuro',
    toggleThemeLight: 'Cambiar fondo del canvas a modo claro',
    profileTitle: 'Cambiar tu nombre y color de colaborador',
    notificationsTitle: 'Notificaciones de menciones',
    // Left Sidebar
    pages: 'Páginas',
    projects: 'Proyectos',
    new: 'Nuevo',
    noPages: 'Sin páginas en este proyecto.',
    arrangeGrid: 'Ordenar en cuadrícula',
    restoreOrder: 'Restaurar orden',
    deletePage: 'Eliminar página',
    searchProject: 'Buscar proyecto...',
    goToId: 'Ir a ID de proyecto...',
    go: 'Ir',
    pageSingular: 'página',
    pagePlural: 'páginas',
    openCount: 'abiertos',
    deleteProject: 'Eliminar proyecto',
    currentProject: 'Proyecto actual',
    // Right Sidebar (Comments)
    searchComments: 'Buscar comentarios...',
    filterComments: 'Filtrar y ordenar comentarios',
    sortByDate: 'Ordenar por fecha',
    sortByReplies: 'Ordenar por respuestas',
    showResolved: 'Mostrar comentarios resueltos',
    onlyMyThreads: 'Solo mis hilos',
    onlyCurrentPage: 'Solo página actual',
    noCommentsResolved: 'No hay comentarios que coincidan.',
    noCommentsPending: 'No hay comentarios pendientes.',
    freeCanvas: 'Canvas libre',
    replySingular: 'respuesta',
    replyPlural: 'respuestas',
    markResolved: 'Marcar como resuelto',
    reopenComment: 'Reabrir comentario',
    deleteComment: 'Eliminar comentario',
    collapseComments: 'Contraer panel de comentarios',
    // Bottom Toolbar
    toolSelect: 'Mover / Seleccionar (V)',
    toolHand: 'Mano / Mover canvas (H o Espacio)',
    toolComment: 'Comentar en web (C)',
    zoomOut: 'Alejar zoom',
    zoomIn: 'Acercar zoom',
    fitScreen: 'Ajustar todo en pantalla',
    groupSelected: 'Agrupar',
    // Group / Paired views
    ungroup: 'Desagrupar',
    separate: 'Separar',
    join: 'Juntar',
    viewsCount: 'vistas',
    pagesCount: 'páginas',
    changeGroupColor: 'Cambiar color del grupo',
    ungroupTooltip: 'Desagrupar y devolver páginas a su estado original',
    // Minimap
    map: 'Mapa',
    showMap: 'Mostrar minimap del canvas',
    hideMap: 'Ocultar minimap',
    mapDragHint: 'Minimap del canvas (clic o arrastra para navegar)',
    // Frame bar & actions
    back: 'Atrás',
    forward: 'Adelante',
    reload: 'Recargar página',
    backMobile: 'Atrás (Mobile)',
    forwardMobile: 'Adelante (Mobile)',
    reloadMobile: 'Recargar Mobile',
    quickSizeTitle: 'Cambiar tamaño de pantalla rápido',
    quickMobileSizeTitle: 'Cambiar tamaño de vista Mobile',
    duplicateAs: 'Duplicar como',
    duplicateFrameTitle: 'Duplicar frame en otra resolución',
    fullPageExpand: 'Ver página cargada completa (expandir altura)',
    fullPageRestore: 'Restaurar altura anterior',
    fullPageMobileExpand: 'Ver página Mobile completa (expandir altura)',
    fullPageMobileRestore: 'Restaurar altura Mobile anterior',
    exportDesktopPng: 'Exportar vista Desktop como PNG',
    exportMobilePng: 'Exportar vista Mobile como PNG',
    exportCurrentView: 'Vista actual (PNG)',
    exportFullPage: 'Página completa (PNG)',
    separateViewsTooltip: 'Separar vistas Desktop y Mobile',
    joinViewsTooltip: 'Juntar vistas Desktop y Mobile',
    embedBlockedTooltip: 'Si la web bloquea la vista previa, mostrar estado vacío / subir captura',
    hideMobileView: 'Ocultar vista Mobile',
    deleteFrame: 'Eliminar frame',
    resizeTooltip: 'Arrastrar para redimensionar',
    commentPlaceholder: 'Escribe tu comentario... (usa @ para mencionar)',
    replyPlaceholder: 'Responder... (usa @ para mencionar)',
    publish: 'Publicar',
    close: 'Cerrar',
    // Frame empty state
    embedBlockedTitle: 'Esta web no permite vista previa en canvas',
    embedBlockedDesc: 'Por políticas de seguridad del sitio (X-Frame-Options), no puede incrustarse directamente.',
    uploadScreenshot: 'Subir captura',
    openWeb: 'Abrir web',
    // Context menu
    addCommentHere: 'Agregar comentario aquí',
    includeMobileView: 'Incluir vista Mobile',
    duplicatePage: 'Duplicar página',
    duplicatePages: 'Duplicar páginas',
    reloadPages: 'Recargar páginas',
    copyToProject: 'Copiar a proyecto',
    copyGroup: 'Copiar grupo',
    openNewTab: 'Abrir en nueva pestaña',
    deletePages: 'Borrar páginas',
    selectedPages: 'páginas seleccionadas',
    // AddFrameModal
    addWebTitle: 'Agregar Página Web',
    urlLabel: 'URL de la página web',
    pageNameLabel: 'Nombre de la página (opcional)',
    viewsToCreate: 'Vistas a crear',
    viewsHelper: 'Marca solo las versiones que quieras crear. Mobile no se agrega automáticamente.',
    cancel: 'Cancelar',
    analyzing: 'Analizando…',
    addPageBtn: 'Agregar Página',
    // QuickSearchModal
    searchModalPlaceholder: 'Buscar páginas, URLs, comentarios o autores...',
    noSearchResults: 'No se encontraron páginas ni comentarios con',
    commentsSection: 'Comentarios',
    // ShortcutsModal
    shortcutsTitle: 'Atajos de teclado y navegación',
    // WelcomeIdentityModal
    profileTitleModal: 'Perfil de colaborador',
    yourName: 'Tu nombre',
    avatarColor: 'Color de avatar',
    saveProfile: 'Guardar',
    // Toast
    goToProject: 'Ir al proyecto',
  },
} as const;

export type TranslationDict = typeof TRANSLATIONS.en;

interface I18nContextValue {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
  toggleLang: () => void;
  t: TranslationDict;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: TRANSLATIONS.en,
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLang>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'es' ? 'es' : 'en';
    } catch {
      return 'en';
    }
  });

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'es' : 'en');
  }, [lang, setLang]);

  return (
    <I18nContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        t: TRANSLATIONS[lang] as TranslationDict,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
