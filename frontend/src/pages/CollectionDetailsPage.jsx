import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useAuth } from '../contexts/AuthContext';
import { PHOTO_GRID_CLASSES } from '../constants/styles';
import Button from '../components/primitives/Button';
import ClientLanguageSelect from '../components/ClientLanguageSelect';
import { LinkExpiryButton, LinkExpiryForm } from '../components/collection/LinkExpiry';
import Badge from '../components/primitives/Badge';
import Accordion from '../components/Accordion';
import SEO from '../components/SEO';
import PromotionalConsentModal from '../components/collection/PromotionalConsentModal';
import SortablePhotoGrid from '../components/collection/SortablePhotoGrid';
import BulkDeleteBar from '../components/collection/BulkDeleteBar';
import UploadFailures from '../components/collection/UploadFailures';
import ClientEmailStatus from '../components/collection/ClientEmailStatus';
import CollectionAnalytics from '../components/collection/CollectionAnalytics';
import OptimizedImage from '../components/primitives/OptimizedImage';
import { api } from '../lib/api';
import { useCollectionData } from '../hooks/useCollectionData';
import { usePhotoUpload } from '../hooks/usePhotoUpload';
import { useLeaveWarning } from '../hooks/useLeaveWarning';
import { useLightbox } from '../hooks/useLightbox';
import { usePhotoFiltering } from '../hooks/usePhotoFiltering';
import { usePhotoReorder } from '../hooks/usePhotoReorder';
import { useBulkPhotoDelete } from '../hooks/useBulkPhotoDelete';
import { useImageLoadingSet } from '../hooks/useImageLoading';
import { downloadCopyScript, isWindows } from '../utils/copyScript';
import { photoUrl } from '../utils/photoUrl';


const EXPIRED_TRIAL_PHOTO_LIMIT = 30;
const STANDARD_PHOTO_LIMIT = 500;
const PHOTO_LIMIT_WARNING_BUFFER = 5;
const DELETE_CONFIRM_DURATION = 8000;

function CollectionDetailsPage() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const fileInputRef = useRef(null);
  const editedFileInputRef = useRef(null);

  // Custom hooks
  const {
    collection, setCollection,
    loading, error,
    selections, setSelections, fetchSelections,
    editedPhotos, hasEditedPhotos, fetchEditedPhotos,
    handleStartSelecting,
    handleArchive,
    handleUnarchive,
    doDeleteCollection,
    handleSaveEdit: handleSaveEditHook,
  } = useCollectionData(id);

  const {
    photos, setPhotos,
    handleDeletePhoto, handleSetCover,
    originals, finals,
    fetchPhotos,
  } = usePhotoUpload(id, collection, setCollection, {
    photos: hasEditedPhotos ? editedPhotos : null,
    reload: fetchEditedPhotos,
  });
  const { progress: uploadProgress, isUploading: anyUploading } = originals;
  const { progress: editedUploadProgress, isUploading: anyEditedUploading } = finals;
  useLeaveWarning(anyUploading || anyEditedUploading, t('collection.uploadLeaveConfirm'));

  const getPhotoUrl = useCallback((idx) => photos[idx] ? photoUrl(photos[idx].storagePath) : null, [photos]);
  const getEditedPhotoUrl = useCallback((idx) => editedPhotos[idx] ? photoUrl(editedPhotos[idx].storagePath) : null, [editedPhotos]);
  const lightbox = useLightbox(photos.length, getPhotoUrl);
  const editedLightbox = useLightbox(editedPhotos.length, getEditedPhotoUrl);
  const { handleImageLoad, handleImageError, isImageLoaded } = useImageLoadingSet();
  const { handleImageLoad: handleEditedLoad, isImageLoaded: isEditedLoaded } = useImageLoadingSet();
  const { user } = useAuth();
  const userIsPro = user?.plan === 'PRO';

  const { filter, setFilter, selectedPhotoIds, filteredPhotos, photoLabelMap, labelCounts } = usePhotoFiltering(photos, selections, id);

  const {
    isReorderMode, isPro, isSaving: isReorderSaving,
    enterReorderMode, cancelReorder, handleDragEnd, saveOrder, hasOrderChanged,
  } = usePhotoReorder(id, photos, setPhotos, user?.plan);

  const {
    isMarkMode, markedIds, isDeleting: isDeletingMarked,
    enterMarkMode, exitMarkMode, toggleMark, markAll, deleteMarked,
  } = useBulkPhotoDelete(id, { status: collection?.status, visiblePhotos: filteredPhotos, setPhotos, setCollection, setSelections });
  const markedChosenByClient = [...markedIds].filter((photoId) => ['SELECTED', 'FAVORITE'].includes(photoLabelMap.get(photoId))).length;

  // Local UI state
  const [dragOver, setDragOver] = useState(false);
  const [dragOverEdited, setDragOverEdited] = useState(false);
  const [showUploadZone, setShowUploadZone] = useState(false);
  const [showEditedFinalsZone, setShowEditedFinalsZone] = useState(false);
  const [showPromotionalModal, setShowPromotionalModal] = useState(false);
  const [actionCardOpen, setActionCardOpen] = useState(true);
  const [showEditForm, setShowEditForm] = useState(false);
  const [editName, setEditName] = useState('');
  const [editClientName, setEditClientName] = useState('');
  const [editClientEmail, setEditClientEmail] = useState('');
  const [editClientLocale, setEditClientLocale] = useState('');
  const [editSourceFolder, setEditSourceFolder] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [showCopyHelp, setShowCopyHelp] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPasswordInput, setShowPasswordInput] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [selectionLimitInput, setSelectionLimitInput] = useState('');
  const [showLimitInput, setShowLimitInput] = useState(false);
  const [showExpiryForm, setShowExpiryForm] = useState(false);
  const [savingLimit, setSavingLimit] = useState(false);
  const [savingNotifications, setSavingNotifications] = useState(false);

  const isExpiredTrial = user?.plan === 'FREE_TRIAL' && user?.subscriptionStatus === 'INACTIVE';
  const isActiveTrial = user?.plan === 'FREE_TRIAL' && user?.subscriptionStatus === 'FREE_TRIAL';
  const photoLimit = isExpiredTrial ? EXPIRED_TRIAL_PHOTO_LIMIT : (isActiveTrial || user?.plan === 'STANDARD') ? STANDARD_PHOTO_LIMIT : null;
  const photoCount = photos.length;
  const atPhotoLimit = photoLimit !== null && photoCount >= photoLimit;
  const nearPhotoLimit = photoLimit !== null && photoCount >= (photoLimit - PHOTO_LIMIT_WARNING_BUFFER);
  const showPhotoLimit = photoLimit !== null;

  // Fetch photos on mount
  useEffect(() => {
    fetchPhotos();
  }, [fetchPhotos]);

  const closeUploadZone = ({ uploadedCount, isLast }) => {
    if (uploadedCount > 0 && isLast) setShowUploadZone(false);
  };

  const handleClientEmailChange = useCallback(
    (lastClientEmail) => setCollection((prev) => ({ ...prev, lastClientEmail })), [setCollection]);

  const handleFileChange = (e) => {
    originals.upload(e.target.files, closeUploadZone);
    e.target.value = "";
  };

  const handleEditedFileChange = (e) => {
    finals.upload(e.target.files);
    e.target.value = "";
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    originals.upload(e.dataTransfer.files, closeUploadZone);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => setDragOver(false);

  const handleEditedDrop = (e) => {
    e.preventDefault();
    setDragOverEdited(false);
    finals.upload(e.dataTransfer.files);
  };

  const handleEditedDragOver = (e) => {
    e.preventDefault();
    setDragOverEdited(true);
  };

  const handleEditedDragLeave = () => setDragOverEdited(false);

  const handleCopyShareLink = () => {
    const url = `${window.location.origin}/share/${collection.shareId}`;
    navigator.clipboard.writeText(url).then(() => {
      toast.success(t("collection.linkCopied"));
    });
  };

  const handleCopyDeliveryLink = () => {
    if (!collection.deliveryToken) {
      toast.error(t('collection.deliveryTokenMissing'));
      return;
    }
    const url = `${window.location.origin}/deliver/${collection.deliveryToken}`;
    navigator.clipboard.writeText(url).then(() => {
      toast.success(t('collection.deliveryLinkCopied'));
    }).catch(() => {
      toast.error(t('collection.linkCopyFailed'));
    });
  };

  const handleDeleteCollection = () => {
    toast(t('collection.confirmDeleteCollection'), {
      position: 'bottom-center',
      action: {
        label: t('collection.delete'),
        onClick: doDeleteCollection,
      },
      cancel: {
        label: t('common.cancel'),
        onClick: () => {},
      },
      duration: DELETE_CONFIRM_DURATION,
    });
  };

  const handleEditCollection = () => {
    setEditName(collection.name || '');
    setEditClientName(collection.clientName || '');
    setEditClientEmail(collection.clientEmail || '');
    setEditClientLocale(collection.clientLocale || i18n.resolvedLanguage);
    setEditSourceFolder(collection.sourceFolder || '');
    const opening = !showEditForm;
    setShowEditForm(opening);
    if (opening) {
      setShowPasswordInput(false);
      setPasswordInput('');
      setShowLimitInput(false);
      setSelectionLimitInput('');
      setShowExpiryForm(false);
    }
  };

  // A photo marked as rejected also counts as labelled, but it is not wanted
  const photosToCopy = photos.filter(p => selectedPhotoIds.has(p.id) && photoLabelMap.get(p.id) !== 'REJECTED');

  const handleCopySelectedPhotos = () => {
    if (!collection.sourceFolder || photosToCopy.length === 0) return;
    downloadCopyScript(collection.sourceFolder, photosToCopy, collection.name);
    setShowCopyHelp(true);
    toast.success(t('collection.copySelectedSuccess', { count: photosToCopy.length }));
  };

  const handleSaveEdit = async () => {
    setIsSavingEdit(true);
    try {
      const success = await handleSaveEditHook({
        name: editName,
        clientName: editClientName,
        clientEmail: editClientEmail,
        clientLocale: editClientLocale,
        sourceFolder: editSourceFolder,
      });
      if (success) {
        setShowEditForm(false);
      }
    } finally {
      setIsSavingEdit(false);
    }
  };


  const handleSavePassword = async () => {
    if (!passwordInput.trim()) return;
    setSavingPassword(true);
    try {
      const { data, error: err } = await api.patch(`/collections/${id}`, { password: passwordInput });
      if (err) {
        toast.error(t('collection.passwordSaveError'));
      } else {
        setCollection(data.collection);
        setPasswordInput('');
        setShowPasswordInput(false);
        toast.success(t('collection.passwordSaved'));
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRemovePassword = async () => {
    setSavingPassword(true);
    try {
      const { data, error: err } = await api.patch(`/collections/${id}`, { password: null });
      if (err) {
        toast.error(t('collection.passwordSaveError'));
      } else {
        setCollection(data.collection);
        toast.success(t('collection.passwordRemoved'));
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveSelectionLimit = async () => {
    const value = parseInt(selectionLimitInput, 10);
    if (!value || value < 1) return;
    setSavingLimit(true);
    try {
      const { data, error: err } = await api.patch(`/collections/${id}`, { selectionLimit: value });
      if (err) {
        toast.error(t('collection.selectionLimitSaveError'));
      } else {
        setCollection(data.collection);
        setSelectionLimitInput('');
        setShowLimitInput(false);
        toast.success(t('collection.selectionLimitSaved'));
      }
    } finally {
      setSavingLimit(false);
    }
  };

  const handleRemoveSelectionLimit = async () => {
    setSavingLimit(true);
    try {
      const { data, error: err } = await api.patch(`/collections/${id}`, { selectionLimit: null });
      if (err) {
        toast.error(t('collection.selectionLimitSaveError'));
      } else {
        setCollection(data.collection);
        toast.success(t('collection.selectionLimitRemoved'));
      }
    } finally {
      setSavingLimit(false);
    }
  };

  const handleToggleEmailNotifications = async () => {
    setSavingNotifications(true);
    try {
      const newValue = !collection.emailNotifications;
      const { data, error: err } = await api.patch(`/collections/${id}`, { emailNotifications: newValue });
      if (err) {
        if (data?.error === 'EMAIL_NOTIFICATIONS_PRO_ONLY') {
          toast.error(t('collection.emailNotificationsProOnly'));
        } else {
          toast.error(t('collection.emailNotificationsSaveError'));
        }
      } else {
        setCollection(data.collection);
        toast.success(newValue
          ? t('collection.emailNotificationsEnabled')
          : t('collection.emailNotificationsDisabled'));
        if (newValue && !collection.clientEmail) {
          toast.info(t('collection.emailNotificationsNoEmail'));
        }
      }
    } finally {
      setSavingNotifications(false);
    }
  };

  if (loading) {
    return (
      <div className="py-10 px-5 text-center font-sans text-white/50">
        {t("collection.loading")}
      </div>
    );
  }

  if (error) {
    return (
      <div className="font-sans max-w-6xl mx-auto">
        <div className="text-red-400 bg-red-500/10 border border-red-500/20 rounded-md px-3.5 py-3 text-sm">
          {t("collection.error")} {error}
        </div>
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="py-10 px-5 text-center font-sans text-white/50">
        {t("collection.notFound")}
      </div>
    );
  }

  // Uploaded finished, only for the public profile: no client and no delivery
  const isPortfolioOnly = collection.isPortfolioOnly;
  const clientEmailStatus = userIsPro && <ClientEmailStatus collection={collection} onChange={handleClientEmailChange} />;
  const hasClientLink = !isPortfolioOnly && ['SELECTING', 'DELIVERED', 'DOWNLOADED'].includes(collection.status);
  const canAddFinals = isPortfolioOnly && collection.status !== 'ARCHIVED';

  const handleDeleteEditedPhoto = (photo) => {
    toast(t('collection.confirmDeletePhoto', { name: photo.filename }), {
      position: 'bottom-center',
      action: {
        label: t('collection.delete'),
        onClick: async () => {
          const { error: deleteError } = await api.delete(`/collections/${id}/edited/${photo.id}`);
          if (deleteError) toast.error(t('collection.photoDeleteFailed'));
          else fetchEditedPhotos();
        },
      },
      cancel: { label: t('common.cancel'), onClick: () => {} },
      duration: DELETE_CONFIRM_DURATION,
    });
  };

  const getStepperConfig = () => {
    const status = collection.status;
    if (isPortfolioOnly) return { steps: [], activeStep: 0, phaseLabel: t('collection.portfolioOnlyLabel') };
    if (status === 'DRAFT') {
      const activeStep = photos.length === 0 ? 0 : 1;
      return {
        steps: [t('collection.stepAddPhotos'), t('collection.stepStartSelecting')],
        activeStep,
        phaseLabel: t('collection.draftPhaseInProgress'),
      };
    }
    if (status === 'SELECTING') {
      return {
        steps: [t('collection.stepUploadPhotos'), t('collection.stepClientSelecting'), t('collection.stepUploadFinals')],
        activeStep: 1,
        phaseLabel: t('collection.selectingPhaseInProgress'),
      };
    }
    if (status === 'REVIEWING') {
      return {
        steps: [t('collection.stepClientSelection'), t('collection.stepUploadFinals'), t('collection.stepDelivered')],
        activeStep: 1,
        phaseLabel: t('collection.reviewPhaseInProgress'),
      };
    }
    if (status === 'DELIVERED') {
      return {
        steps: [t('collection.stepClientSelection'), t('collection.stepUploadFinals'), t('collection.stepDelivered')],
        activeStep: 2,
        phaseLabel: t('collection.deliveredPhaseComplete'),
      };
    }
    if (status === 'DOWNLOADED') {
      return {
        steps: [t('collection.stepClientSelection'), t('collection.stepUploadFinals'), t('collection.stepDelivered')],
        activeStep: 2,
        phaseLabel: t('collection.downloadedPhaseComplete'),
      };
    }
    return { steps: [], activeStep: 0, phaseLabel: '' };
  };

  return (
    <div className="font-sans max-w-6xl mx-auto">
      <SEO title={collection.name} path={`/collection/${id}`} noindex />
      {/* ── Back link ── */}
      <Link
        to="/collections"
        className="inline-flex items-center gap-1.5 text-sm text-white/50 hover:text-indigo-400 no-underline mb-5 transition-colors"
      >
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        {t("collection.backToCollections")}
      </Link>

      {/* ── Collection Analytics (Business) ── */}
      {!isPortfolioOnly && <CollectionAnalytics collectionId={id} isPro={isPro} />}

      {/* ── Collection Action Card ── */}
      <div className="bg-white/[0.04] border border-white/10 rounded-[10px] shadow-xl mb-5">
        {/* Header */}
        <button
          onClick={() => setActionCardOpen(o => !o)}
          className="w-full flex items-center px-5 py-4 cursor-pointer gap-3 text-left bg-transparent border-none"
        >
          <div className="w-9 h-9 rounded-full bg-[linear-gradient(135deg,#3b82f6,#6366f1)] flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
          </div>
          <div className="flex-1 min-w-0 flex flex-wrap items-baseline gap-x-2">
            <span className="min-w-0 break-words text-base font-bold text-white">{collection.name}</span>
            {(collection.clientName || collection.clientEmail) && (
              <span className="min-w-0 break-words text-sm text-white/50 font-normal">
                {[collection.clientName, collection.clientEmail].filter(Boolean).join(' · ')}
              </span>
            )}
          </div>
          <Badge status={collection.status}>{t(isPortfolioOnly && collection.status !== 'ARCHIVED' ? 'collection.portfolioOnlyBadge' : `collection.status.${collection.status}`)}</Badge>
          <svg
            className={`w-5 h-5 text-white/40 transition-transform duration-300 ${actionCardOpen ? 'rotate-180' : ''}`}
            fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {/* Body */}
        <div className={`transition-all duration-300 overflow-hidden ${actionCardOpen ? 'max-h-[900px]' : 'max-h-0'}`}>
          <div className="px-5 pb-5">
            {/* Phase subtitle + horizontal stepper */}
            {(() => {
              const { steps, activeStep, phaseLabel } = getStepperConfig();
              return (
                <>
                  <p className="text-sm text-white/50 mb-4">{phaseLabel}</p>

                  {/* Horizontal stepper */}
                  {steps.length > 0 && (
                    <div className="flex items-start gap-0 mb-5">
                      {steps.map((step, idx) => (
                        <div key={step} className="flex items-start" style={{ flex: idx < steps.length - 1 ? '1 1 0%' : '0 0 auto' }}>
                          <div className="flex flex-col items-center gap-1 min-w-0">
                            <div className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0
                              ${idx < activeStep ? 'bg-blue-600 text-white' : ''}
                              ${idx === activeStep ? 'bg-[linear-gradient(135deg,#3b82f6,#6366f1)] text-white ring-4 ring-indigo-500/20' : ''}
                              ${idx > activeStep ? 'bg-white/[0.08] text-white/40' : ''}`}
                            >
                              {idx < activeStep ? (
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </svg>
                              ) : idx + 1}
                            </div>
                            <span className={`text-[11px] font-medium text-center leading-tight
                              ${idx === activeStep ? 'text-indigo-400' : 'text-white/40'}`}
                              style={{ maxWidth: '70px' }}
                            >
                              {step}
                            </span>
                          </div>
                          {idx < steps.length - 1 && (
                            <div className={`flex-1 h-px mx-2 mt-3.5 ${idx < activeStep ? 'bg-blue-400' : 'bg-white/[0.12]'}`} />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}

            {canAddFinals && (
              <div className="rounded-xl p-6 flex flex-col items-center text-center gap-3 bg-white/[0.04] border border-white/[0.08] mb-2">
                <p className="text-white font-bold text-lg m-0">
                  {t(editedPhotos.length > 0 ? 'collection.portfolioReadyTitle' : 'collection.portfolioUploadTitle')}
                </p>
                <p className="text-white/70 text-sm m-0">
                  {t(editedPhotos.length > 0 ? 'collection.portfolioReadyDesc' : 'collection.portfolioUploadDesc')}
                </p>
                {editedPhotos.length > 0 && (
                  <Link
                    to="/public-profile#works"
                    className="inline-flex items-center min-h-[44px] px-6 rounded-lg text-sm font-semibold text-white no-underline bg-[linear-gradient(135deg,#3b82f6,#6366f1)] hover:opacity-90 transition-opacity"
                  >
                    {t('publicProfile.showCollection')}
                  </Link>
                )}
              </div>
            )}

            {/* Gradient Action Card */}
            {collection.status === 'DRAFT' && (
              <div className="rounded-xl p-6 flex flex-col items-center text-center gap-3 bg-white/[0.04] border border-white/[0.08] mb-2">
                <svg className="w-10 h-10 text-white/60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                </svg>
                <div>
                  <p className="text-white font-bold text-lg m-0">{t('collection.addPhotosTitle')}</p>
                  <p className="text-white/50 text-sm m-0 mt-1">{t('collection.addPhotosDesc')}</p>
                </div>
                <div className="flex gap-2 flex-wrap justify-center">
                  {photos.length === 0 ? (
                    <Button variant="action" onClick={() => setShowUploadZone(!showUploadZone)}>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                      </svg>
                      {t('collection.addPhotos')}
                    </Button>
                  ) : (
                    <>
                      <Button variant="secondary" onClick={() => setShowUploadZone(!showUploadZone)}>
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                        </svg>
                        {t('collection.addMorePhotos')}
                      </Button>
                      <Button variant="action" onClick={handleStartSelecting} disabled={originals.isBusy}>
                        {t('collection.startSelecting')}
                      </Button>
                    </>
                  )}
                </div>
                {photos.length > 0 && (
                  <p className="text-white/50 text-xs m-0">{t('collection.photosCount', { count: photos.length })}</p>
                )}
              </div>
            )}

            {collection.status === 'SELECTING' && (
              <div className="rounded-xl p-6 flex flex-col items-center text-center gap-3 bg-blue-500/[0.06] border border-blue-500/[0.12] mb-2">
                <svg className="w-10 h-10 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
                <div>
                  <p className="text-white font-bold text-lg m-0">{t('collection.waitingForClientTitle')}</p>
                  <p className="text-white/50 text-sm m-0 mt-1">{t('collection.waitingForClientDesc')}</p>
                </div>
                <Button variant="secondary" onClick={handleCopyShareLink}>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                  </svg>
                  {t('collection.copyShareLink')}
                </Button>
                {clientEmailStatus}
              </div>
            )}

            {collection.status === 'REVIEWING' && (
              <div className="rounded-xl p-6 flex flex-col items-center text-center gap-3 bg-amber-500/[0.06] border border-amber-500/[0.12] mb-2">
                <svg className="w-10 h-10 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                </svg>
                <div>
                  <p className="text-white font-bold text-lg m-0">{t('collection.uploadFinalsHeroTitle')}</p>
                  <p className="text-white/50 text-sm m-0 mt-1">{t('collection.uploadFinalsHeroDesc')}</p>
                </div>
                <div className="flex gap-2 flex-wrap justify-center">
                  <Button variant={editedPhotos.length > 0 ? 'secondary' : 'action'} onClick={() => setShowEditedFinalsZone(!showEditedFinalsZone)}>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                    {t('collection.uploadEditedFinalsButton')}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={user?.plan === 'PRO' ? handleCopySelectedPhotos : undefined}
                    disabled={user?.plan !== 'PRO' || !collection.sourceFolder || photosToCopy.length === 0}
                    title={user?.plan !== 'PRO' ? t('collection.copySelectedProOnly') : undefined}
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75" />
                    </svg>
                    {t('collection.copySelectedButton')}
                    {user?.plan !== 'PRO' && (
                      <span className="ml-1 text-[10px] font-bold bg-indigo-500/20 text-indigo-400 px-1.5 py-0.5 rounded-full leading-none">Business</span>
                    )}
                  </Button>
                  {editedPhotos.length > 0 && (
                    <Button variant="action" onClick={() => setShowPromotionalModal(true)} disabled={finals.isBusy}>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      {t('collection.markAsDelivered')}
                    </Button>
                  )}
                </div>
                {editedPhotos.length > 0 && (
                  <p className="text-white/50 text-xs m-0">{t('collection.editedPhotosCount', { count: editedPhotos.length })}</p>
                )}
                {editedPhotos.length === 0 && (
                  <p className="text-white/50 text-xs m-0">{t('collection.markAsDeliveredHint')}</p>
                )}
                {showCopyHelp && (
                  <p className="text-white/70 text-sm m-0 max-w-lg">{t(isWindows() ? 'collection.copyHelpWindows' : 'collection.copyHelpMac')}</p>
                )}
                {photosToCopy.length > 0 && !collection.sourceFolder && (
                  <p className="text-amber-400/80 text-xs m-0">{t('collection.setSourceFolderHint')}</p>
                )}
              </div>
            )}

            {collection.status === 'DELIVERED' && !isPortfolioOnly && (
              <div className="rounded-xl p-6 flex flex-col items-center text-center gap-3 bg-emerald-500/[0.08] border border-emerald-500/[0.15] mb-2">
                <svg className="w-10 h-10 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                <div>
                  <p className="text-white font-bold text-lg m-0">{t('collection.readyToDeliverTitle')}</p>
                  <p className="text-white/50 text-sm m-0 mt-1">{t('collection.readyToDeliverDesc')}</p>
                </div>
                <Button variant="action" onClick={handleCopyDeliveryLink}>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  {t('collection.copyDeliveryLink')}
                </Button>
                {clientEmailStatus}
              </div>
            )}

            {collection.status === 'DOWNLOADED' && !isPortfolioOnly && (
              <div className="rounded-xl p-6 flex flex-col items-center text-center gap-3 bg-green-500/[0.10] border border-green-500/[0.20] mb-2">
                <svg className="w-10 h-10 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div>
                  <p className="font-bold text-lg m-0 animate-text-glow">{t('collection.downloadedTitle')}</p>
                  <p className="text-white/50 text-sm m-0 mt-1">{t('collection.downloadedDesc')}</p>
                </div>
                <Button variant="secondary" onClick={handleCopyDeliveryLink}>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  {t('collection.copyDeliveryLink')}
                </Button>
                {clientEmailStatus}
              </div>
            )}

            {collection.status === 'ARCHIVED' && (
              <div className={`rounded-xl p-6 flex flex-col items-center text-center gap-3 mb-2 ${
                collection.deleteAt ? 'bg-red-500/5 border border-red-500/15' : 'bg-white/[0.03] border border-white/[0.06]'
              }`}>
                <svg className="w-10 h-10 text-white/30" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
                <div>
                  <p className="text-white/60 font-bold text-lg m-0">{t('collection.status.ARCHIVED')}</p>
                  <p className="text-white/40 text-sm m-0 mt-1">{t('collection.nextStep.ARCHIVED')}</p>
                  {collection.deleteAt && (
                    <p className="text-red-400/80 text-sm m-0 mt-2 font-medium">
                      {t('collection.deleteCountdown', {
                        days: Math.max(0, Math.ceil((new Date(collection.deleteAt) - Date.now()) / 86_400_000))
                      })}
                    </p>
                  )}
                  {!collection.deleteAt && user?.plan !== 'FREE_TRIAL' && (
                    <button
                      onClick={handleUnarchive}
                      className="mt-3 px-4 py-2 text-sm font-medium rounded-lg bg-white/[0.06] text-white/70 border border-white/10 hover:bg-white/[0.1] transition-colors"
                    >
                      {t('collection.unarchive')}
                    </button>
                  )}
                </div>
              </div>
            )}

            {collection.status === 'DOWNLOADED' && collection.autoArchiveAt && (
              <div className="rounded-lg px-4 py-3 bg-amber-500/10 border border-amber-500/20 text-sm text-amber-400/90 mb-2">
                {t('collection.autoArchiveCountdown', {
                  days: Math.max(0, Math.ceil((new Date(collection.autoArchiveAt) - Date.now()) / 86_400_000))
                })}
              </div>
            )}
          </div>

          {/* Footer Action Bar */}
          <div className="border-t border-white/[0.08] px-5 py-3 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button
              onClick={handleEditCollection}
              className="flex items-center gap-1.5 text-xs text-white/50 hover:text-indigo-400 transition-colors bg-transparent border-none cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
              {t('collection.editCollection')}
            </button>
            {/* Password Protection (SELECTING / DELIVERED) */}
            {!isPortfolioOnly && (collection.status === 'SELECTING' || collection.status === 'DELIVERED') && (
              collection.hasPassword ? (
                <span className="flex items-center gap-1.5 text-xs">
                  <svg className="w-3.5 h-3.5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  <span className="text-indigo-400 font-medium">{t('collection.passwordEnabled')}</span>
                  <button
                    onClick={handleRemovePassword}
                    disabled={savingPassword}
                    className="text-white/40 hover:text-red-400 transition-colors bg-transparent border-none cursor-pointer disabled:opacity-50 ml-0.5"
                    title={t('collection.passwordRemove')}
                  >
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </span>
              ) : (
                <button
                  onClick={() => { setShowPasswordInput(true); setShowExpiryForm(false); setShowEditForm(false); setShowLimitInput(false); setSelectionLimitInput(''); }}
                  className="flex items-center gap-1.5 text-xs text-white/50 hover:text-indigo-400 transition-colors bg-transparent border-none cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  {t('collection.passwordProtection')}
                </button>
              )
            )}
            {hasClientLink && (
              <LinkExpiryButton
                date={collection.expiresOn}
                onClick={() => {
                  setShowExpiryForm((open) => !open);
                  setShowEditForm(false);
                  setShowPasswordInput(false);
                  setPasswordInput('');
                  setShowLimitInput(false);
                  setSelectionLimitInput('');
                }}
              />
            )}
            {/* Selection Limit (SELECTING only) */}
            {collection.status === 'SELECTING' && (
              collection.selectionLimit ? (
                <span className="flex items-center gap-1.5 text-xs">
                  <svg className="w-3.5 h-3.5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                  <span className="text-indigo-400 font-medium">{t('collection.selectionLimitSet', { limit: collection.selectionLimit })}</span>
                  <button
                    onClick={handleRemoveSelectionLimit}
                    disabled={savingLimit}
                    className="text-white/40 hover:text-red-400 transition-colors bg-transparent border-none cursor-pointer disabled:opacity-50 ml-0.5"
                    title={t('collection.removeSelectionLimit')}
                  >
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </span>
              ) : (
                <button
                  onClick={() => { setShowLimitInput(true); setShowExpiryForm(false); setShowEditForm(false); setShowPasswordInput(false); setPasswordInput(''); }}
                  className="flex items-center gap-1.5 text-xs text-white/50 hover:text-indigo-400 transition-colors bg-transparent border-none cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                  {t('collection.addSelectionLimit')}
                </button>
              )
            )}
            {/* Email Notifications toggle (all active phases) */}
            {!isPortfolioOnly && collection?.status !== 'ARCHIVED' && (
              user?.plan === 'PRO' ? (
                <button
                  onClick={handleToggleEmailNotifications}
                  disabled={savingNotifications}
                  className={`flex items-center gap-1.5 text-xs transition-colors bg-transparent border-none cursor-pointer disabled:opacity-50 ${
                    collection.emailNotifications
                      ? 'text-indigo-400'
                      : 'text-white/50 hover:text-indigo-400'
                  }`}
                >
                  <svg className="w-3.5 h-3.5" fill={collection.emailNotifications ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
                  </svg>
                  {collection.emailNotifications
                    ? t('collection.emailNotificationsOn')
                    : t('collection.emailNotificationsOff')}
                </button>
              ) : (
                <button
                  disabled
                  title={t('collection.emailNotificationsProOnly')}
                  className="flex items-center gap-1.5 text-xs text-white/30 bg-transparent border-none cursor-not-allowed"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
                  </svg>
                  {t('collection.emailNotificationsOff')}
                  <span className="ml-0.5 px-1 py-0.5 text-[10px] font-bold rounded bg-indigo-500/20 text-indigo-400 leading-none">Business</span>
                </button>
              )
            )}
            {/* Spacer to push destructive actions right */}
            <div className="ml-auto flex items-center gap-5">
              <button
                onClick={handleDeleteCollection}
                disabled={originals.isBusy || finals.isBusy}
                className="flex items-center gap-1.5 text-xs text-white/50 hover:text-red-400 transition-colors bg-transparent border-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                {t('collection.delete')}
              </button>
              {(collection?.status === 'DELIVERED' || collection?.status === 'DOWNLOADED') && (
                <button
                  onClick={handleArchive}
                  disabled={originals.isBusy || finals.isBusy}
                  className="flex items-center gap-1.5 text-xs text-white/50 hover:text-white/80 transition-colors bg-transparent border-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                  </svg>
                  {t('collection.archive')}
                </button>
              )}
              {collection?.status === 'ARCHIVED' && user?.plan !== 'FREE_TRIAL' && (
                <button
                  onClick={handleUnarchive}
                  className="flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 transition-colors bg-transparent border-none cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 9l6-6m0 0l6 6m-6-6v12a6 6 0 01-12 0v-3" />
                  </svg>
                  {t('collection.unarchive')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Inline Edit Form ── */}
      {showEditForm && (
        <div className="bg-white/[0.04] border border-white/10 rounded-[10px] px-6 py-5 mb-5">
          <h3 className="text-sm font-bold text-white/70 mb-4">{t('collection.editCollection')}</h3>
          <div className="flex flex-col gap-3">
            <div>
              <label htmlFor="edit-name" className="text-xs font-semibold text-white/50 uppercase tracking-[0.06em] block mb-1">{t('collection.editName')}</label>
              <input
                id="edit-name"
                type="text"
                value={editName}
                onChange={e => setEditName(e.target.value)}
                className="w-full bg-white/[0.06] border border-white/[0.12] rounded px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/70 placeholder:text-white/20"
              />
            </div>
            <div>
              <label htmlFor="edit-client-name" className="text-xs font-semibold text-white/50 uppercase tracking-[0.06em] block mb-1">{t('collection.editClientName')}</label>
              <input
                id="edit-client-name"
                type="text"
                value={editClientName}
                onChange={e => setEditClientName(e.target.value)}
                className="w-full bg-white/[0.06] border border-white/[0.12] rounded px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/70 placeholder:text-white/20"
              />
            </div>
            <div>
              <label htmlFor="edit-client-email" className="text-xs font-semibold text-white/50 uppercase tracking-[0.06em] block mb-1">{t('collection.editClientEmail')}</label>
              <input
                id="edit-client-email"
                type="email"
                value={editClientEmail}
                onChange={e => setEditClientEmail(e.target.value)}
                className="w-full bg-white/[0.06] border border-white/[0.12] rounded px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/70 placeholder:text-white/20"
              />
            </div>
            <div>
              <label htmlFor="edit-client-language" className="text-xs font-semibold text-white/50 uppercase tracking-[0.06em] block mb-1">{t('collections.clientLanguageLabel')}</label>
              <ClientLanguageSelect id="edit-client-language" value={editClientLocale} onChange={setEditClientLocale} />
            </div>
            <div>
              <label htmlFor="edit-source-folder" className="text-xs font-semibold text-white/50 uppercase tracking-[0.06em] block mb-1">{t('collection.editSourceFolder')}</label>
              <input
                id="edit-source-folder"
                type="text"
                value={editSourceFolder}
                onChange={e => setEditSourceFolder(e.target.value)}
                placeholder={t('collection.sourceFolderPlaceholder')}
                className="w-full bg-white/[0.06] border border-white/[0.12] rounded px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/70 placeholder:text-white/20"
              />
              <p className="text-[11px] text-white/40 mt-1 mb-0">{t('collection.sourceFolderHint')}</p>
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <Button variant="primary" onClick={handleSaveEdit} disabled={isSavingEdit}>
              {t('collection.saveChanges')}
            </Button>
            <Button variant="secondary" onClick={() => setShowEditForm(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      )}

      {/* ── Password Input Card ── */}
      {showPasswordInput && !collection.hasPassword && (collection.status === 'SELECTING' || collection.status === 'DELIVERED') && (
        <div className="bg-white/[0.04] border border-white/10 rounded-[10px] px-6 py-5 mb-5">
          <h3 className="text-sm font-bold text-white/70 mb-3">{t('collection.passwordProtection')}</h3>
          <div className="flex items-center gap-2 max-w-sm">
            <input
              type="text"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder={t('collection.passwordPlaceholder')}
              className="flex-1 px-3 py-2 bg-white/[0.06] border border-white/[0.12] rounded-lg text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-indigo-500/70 focus:bg-white/[0.08]"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && handleSavePassword()}
            />
            <Button variant="primary" onClick={handleSavePassword} disabled={!passwordInput.trim() || savingPassword}>
              {t('collection.passwordSet')}
            </Button>
            <Button variant="secondary" onClick={() => { setShowPasswordInput(false); setPasswordInput(''); }}>
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      )}

      {showExpiryForm && hasClientLink && (
        <LinkExpiryForm
          collection={collection}
          onSaved={(updated) => { setCollection(updated); setShowExpiryForm(false); }}
          onClose={() => setShowExpiryForm(false)}
        />
      )}

      {/* ── Selection Limit Input Card ── */}
      {showLimitInput && !collection.selectionLimit && collection.status === 'SELECTING' && (
        <div className="bg-white/[0.04] border border-white/10 rounded-[10px] px-6 py-5 mb-5">
          <h3 className="text-sm font-bold text-white/70 mb-3">{t('collection.addSelectionLimit')}</h3>
          <div className="flex items-center gap-2 max-w-sm">
            <input
              type="number"
              min="1"
              value={selectionLimitInput}
              onChange={(e) => setSelectionLimitInput(e.target.value)}
              placeholder={t('collection.selectionLimitPlaceholder')}
              className="flex-1 px-3 py-2 bg-white/[0.06] border border-white/[0.12] rounded-lg text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-indigo-500/70 focus:bg-white/[0.08] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && handleSaveSelectionLimit()}
            />
            <Button variant="primary" onClick={handleSaveSelectionLimit} disabled={!selectionLimitInput || parseInt(selectionLimitInput, 10) < 1 || savingLimit}>
              {t('collection.setSelectionLimit')}
            </Button>
            <Button variant="secondary" onClick={() => { setShowLimitInput(false); setSelectionLimitInput(''); }}>
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      )}

      {showPromotionalModal && (
        <PromotionalConsentModal
          collection={collection}
          photos={editedPhotos}
          onClose={() => setShowPromotionalModal(false)}
          onDelivered={(updatedCollection) => {
            setCollection(updatedCollection);
            setShowPromotionalModal(false);
            toast.success(t('collection.markedAsDelivered'));
          }}
        />
      )}

      {[originals, finals].map((queue, index) => (
        <UploadFailures
          key={index === 0 ? 'originals' : 'finals'}
          failures={queue.failures}
          isBusy={queue.isBusy}
          onRetry={() => queue.retry(index === 0 ? closeUploadZone : undefined)}
          onDismiss={queue.dismissFailures}
        />
      ))}

      {/* ── Upload Dropzone (only shown when showUploadZone is true and status is DRAFT) ── */}
      {showUploadZone && collection.status === 'DRAFT' && (
        <div className="bg-white/[0.04] border border-white/10 rounded-lg shadow-xl px-6 py-5 mb-3">
          <h2 className="mt-0 mb-4 text-sm font-bold text-white/70 uppercase tracking-[0.05em]">
            {photos.length === 0 ? t("collection.photos") : t("collection.uploadMore")}
          </h2>

          {showPhotoLimit && nearPhotoLimit && (
            <div className={`mb-3 px-3 py-2 rounded-md text-xs flex items-center justify-between gap-2 ${
              atPhotoLimit
                ? 'bg-red-500/10 border border-red-500/20 text-red-400'
                : 'bg-amber-500/10 border border-amber-500/20 text-amber-400'
            }`}>
              <span>{t('plans.photosUsed', { used: photoCount, limit: photoLimit })}{atPhotoLimit ? ' — ' + t('plans.limitReachedPhotos') : ''}</span>
              <Link to="/payments" className="font-semibold underline shrink-0 hover:no-underline">{t('plans.upgradeLink')}</Link>
            </div>
          )}

          {atPhotoLimit ? (
            <div className="border-2 border-dashed rounded flex flex-col items-center justify-center gap-2 py-8 border-white/[0.12] bg-white/[0.02] opacity-60 cursor-not-allowed">
              <p className="m-0 text-sm font-medium text-white/50">{t('plans.limitReachedPhotos')}</p>
              <Link to="/payments" className="text-xs text-indigo-400 underline">{t('plans.upgradeLink')}</Link>
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              aria-label={t("collection.uploadZoneLabel")}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              className={`border-2 border-dashed rounded flex flex-col items-center justify-center gap-2 py-8 cursor-pointer transition-all duration-300 select-none
                ${dragOver
                  ? "border-indigo-500 bg-indigo-500/10"
                  : "border-white/[0.15] bg-white/[0.02] hover:border-indigo-500/40 hover:bg-indigo-500/5"
                }`}
            >
              <svg className={`w-9 h-9 ${dragOver ? "text-indigo-400" : "text-white/40"}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
              </svg>
              <p className="m-0 text-sm font-medium text-white/60">
                {t("collection.uploadZoneLabel")}
              </p>
              <p className="m-0 text-xs text-white/50">
                {t("collection.uploadZoneHint")}
              </p>
              {/* Upload progress bar + counter */}
              {uploadProgress.total > 0 && (
                <div className="w-full max-w-[220px] flex flex-col items-center gap-1.5 mt-1">
                  <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                      style={{ width: `${Math.round((uploadProgress.completed / uploadProgress.total) * 100)}%` }}
                    />
                  </div>
                  <p className="m-0 text-xs text-indigo-400 font-medium">
                    {anyUploading && <span className="animate-pulse">{t("collection.uploading")}</span>}
                    {!anyUploading && uploadProgress.completed === uploadProgress.total && t("collection.uploadComplete")}
                    {' '}{uploadProgress.completed}/{uploadProgress.total}
                  </p>
                </div>
              )}
            </div>
          )}
          <button
            onClick={() => setShowUploadZone(false)}
            className="mt-3 text-xs text-white/50 hover:text-white/70 bg-transparent border-none cursor-pointer"
          >
            {t("common.cancel")}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
      )}

      {/* ── Edited Finals Upload Zone (REVIEWING, collapsible; always open for portfolio-only collections) ── */}
      {(canAddFinals || (showEditedFinalsZone && collection.status === 'REVIEWING')) && (
        <div className="bg-white/[0.04] border border-white/10 rounded-lg shadow-xl px-6 py-5 mb-3">
          <h2 className="mt-0 mb-4 text-sm font-bold text-white/70 uppercase tracking-[0.05em]">
            {t('collection.editedFinalsTitle')}
            {editedPhotos.length > 0 && (
              <span className="ml-2 text-xs font-normal text-white/50 normal-case tracking-normal">
                {t('collection.editedPhotosCount', { count: editedPhotos.length })}
              </span>
            )}
          </h2>

          {/* Green-themed drop zone */}
          <div
            role="button"
            tabIndex={0}
            aria-label={t('collection.editedUploadZoneLabel')}
            onClick={() => editedFileInputRef.current?.click()}
            onKeyDown={(e) => e.key === 'Enter' && editedFileInputRef.current?.click()}
            onDrop={handleEditedDrop}
            onDragOver={handleEditedDragOver}
            onDragLeave={handleEditedDragLeave}
            className={`border-2 border-dashed rounded flex flex-col items-center justify-center gap-2 py-10 cursor-pointer transition-colors select-none ${
              dragOverEdited
                ? 'border-green-500 bg-green-500/10'
                : 'border-green-500/30 bg-green-500/5 hover:border-green-500/50'
            }`}
          >
            <svg className="w-9 h-9 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
            </svg>
            <p className="m-0 text-sm font-medium text-white/60">
              {t('collection.editedUploadZoneLabel')}
            </p>
            <p className="m-0 text-xs text-white/50">
              {t('collection.editedUploadZoneHint')}
            </p>
            {/* Edited upload progress bar + counter */}
            {editedUploadProgress.total > 0 && (
              <div className="w-full max-w-[220px] flex flex-col items-center gap-1.5 mt-1">
                <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-500 rounded-full transition-all duration-300"
                    style={{ width: `${Math.round((editedUploadProgress.completed / editedUploadProgress.total) * 100)}%` }}
                  />
                </div>
                <p className="m-0 text-xs text-green-400 font-medium">
                  {anyEditedUploading && <span className="animate-pulse">{t("collection.uploading")}</span>}
                  {!anyEditedUploading && editedUploadProgress.completed === editedUploadProgress.total && t("collection.uploadComplete")}
                  {' '}{editedUploadProgress.completed}/{editedUploadProgress.total}
                </p>
              </div>
            )}
          </div>

          <input
            ref={editedFileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={handleEditedFileChange}
          />

          {/* Edited photos grid (portfolio-only collections show it below) */}
          {!canAddFinals && editedPhotos.length > 0 && (
            <div className={`mt-4 ${PHOTO_GRID_CLASSES}`}>
              {editedPhotos.map((photo) => (
                <div key={photo.id} className="relative group aspect-square rounded-sm overflow-hidden bg-white/[0.06]">
                  <OptimizedImage
                    src={photoUrl(photo.storagePath)}
                    alt={photo.filename}
                    lqip={photo.lqip}
                    className="w-full h-full object-cover"
                    containerClassName="w-full h-full"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Cancel button to collapse zone */}
          {!canAddFinals && (
            <button
              onClick={() => setShowEditedFinalsZone(false)}
              className="mt-3 text-xs text-white/50 hover:text-white/70 transition-colors bg-transparent border-none cursor-pointer"
            >
              {t("common.cancel")}
            </button>
          )}
        </div>
      )}

      {/* ── Photo Grid Accordion (hidden when DELIVERED/DOWNLOADED — edited photos shown instead) ── */}
      {photos.length > 0 && !['DELIVERED', 'DOWNLOADED'].includes(collection.status) && (
        <Accordion title={t("collection.photos")} defaultOpen={true}>
          {/* Filter tabs */}
          {selections.length > 0 && (
            <div className={`flex gap-2 mb-4 border-b border-white/[0.08] overflow-x-auto ${isReorderMode ? 'opacity-50 pointer-events-none' : ''}`}>
              {userIsPro ? (
                <>
                  {[
                    { key: 'all', label: t('collection.filterAll'), count: photos.length, active: 'text-indigo-400 border-b-2 border-indigo-400' },
                    { key: 'favorite', label: t('collection.filterFavorite'), count: labelCounts.FAVORITE, active: 'text-amber-400 border-b-2 border-amber-400', prefix: '★ ' },
                    { key: 'label-selected', label: t('collection.filterSelected'), count: labelCounts.SELECTED, active: 'text-indigo-400 border-b-2 border-indigo-400' },
                    { key: 'rejected', label: t('collection.filterRejected'), count: labelCounts.REJECTED, active: 'text-red-400 border-b-2 border-red-400' },
                    { key: 'not-labeled', label: t('collection.filterNotLabeled'), count: photos.length - selectedPhotoIds.size, active: 'text-indigo-400 border-b-2 border-indigo-400' },
                  ].map(({ key, label, count, active, prefix }) => (
                    <button
                      key={key}
                      onClick={() => setFilter(key)}
                      disabled={isReorderMode}
                      className={`px-4 py-2 text-sm font-semibold transition-colors bg-transparent border-0 cursor-pointer outline-none focus:outline-none focus-visible:outline-none whitespace-nowrap ${
                        filter === key ? active : 'text-white/50 hover:text-white/70'
                      }`}
                    >
                      {prefix || ''}{label} ({count})
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <button
                    onClick={() => setFilter('all')}
                    disabled={isReorderMode}
                    className={`px-4 py-2 text-sm font-semibold transition-colors bg-transparent border-0 cursor-pointer outline-none focus:outline-none focus-visible:outline-none ${
                      filter === 'all'
                        ? 'text-indigo-400 border-b-2 border-indigo-400'
                        : 'text-white/50 hover:text-white/70'
                    }`}
                  >
                    {t('collection.filterAll')} ({photos.length})
                  </button>
                  <button
                    onClick={() => setFilter('selected')}
                    disabled={isReorderMode}
                    className={`px-4 py-2 text-sm font-semibold transition-colors bg-transparent border-0 cursor-pointer outline-none focus:outline-none focus-visible:outline-none ${
                      filter === 'selected'
                        ? 'text-indigo-400 border-b-2 border-indigo-400'
                        : 'text-white/50 hover:text-white/70'
                    }`}
                  >
                    {t('collection.filterSelected')} ({selectedPhotoIds.size})
                  </button>
                  <button
                    onClick={() => setFilter('not-selected')}
                    disabled={isReorderMode}
                    className={`px-4 py-2 text-sm font-semibold transition-colors bg-transparent border-0 cursor-pointer outline-none focus:outline-none focus-visible:outline-none ${
                      filter === 'not-selected'
                        ? 'text-indigo-400 border-b-2 border-indigo-400'
                        : 'text-white/50 hover:text-white/70'
                    }`}
                  >
                    {t('collection.filterNotSelected')} ({photos.length - selectedPhotoIds.size})
                  </button>
                </>
              )}
            </div>
          )}

          {/* Reorder toolbar */}
          <div className="flex items-center gap-2 mb-4">
            {!isReorderMode ? (
              <button
                onClick={enterReorderMode}
                disabled={!isPro || filter !== 'all' || isMarkMode}
                title={!isPro ? t('collection.reorderProOnly') : filter !== 'all' ? t('collection.reorderFilterWarning') : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                  isPro && filter === 'all' && !isMarkMode
                    ? 'bg-white/[0.06] text-white/70 border-white/10 hover:bg-white/[0.1] cursor-pointer'
                    : 'bg-white/[0.03] text-white/30 border-white/[0.06] cursor-not-allowed'
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
                  <circle cx="5" cy="3" r="1.5" /><circle cx="11" cy="3" r="1.5" />
                  <circle cx="5" cy="8" r="1.5" /><circle cx="11" cy="8" r="1.5" />
                  <circle cx="5" cy="13" r="1.5" /><circle cx="11" cy="13" r="1.5" />
                </svg>
                {t('collection.reorder')}
                {!isPro && (
                  <span className="ml-1 text-[10px] font-bold bg-indigo-500/20 text-indigo-400 px-1.5 py-0.5 rounded-full">Business</span>
                )}
              </button>
            ) : (
              <>
                <button
                  onClick={saveOrder}
                  disabled={isReorderSaving || !hasOrderChanged()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-[linear-gradient(135deg,#3b82f6_0%,#6366f1_100%)] text-white shadow-[0_4px_16px_rgba(99,102,241,0.35)] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed transition-opacity"
                >
                  {isReorderSaving ? '...' : t('collection.saveOrder')}
                </button>
                <button
                  onClick={cancelReorder}
                  disabled={isReorderSaving}
                  className="inline-flex items-center px-3 py-1.5 text-sm rounded-lg bg-transparent text-white/60 hover:bg-white/[0.06] cursor-pointer transition-colors"
                >
                  {t('common.cancel')}
                </button>
              </>
            )}
            {!isReorderMode && !isMarkMode && (
              <button
                onClick={enterMarkMode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border bg-white/[0.06] text-white/70 border-white/10 hover:bg-white/[0.1] cursor-pointer transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="3" /><path d="M8 12l3 3 5-6" />
                </svg>
                {t('collection.markPhotos')}
              </button>
            )}
          </div>

          <SortablePhotoGrid
            photos={isReorderMode ? photos : filteredPhotos}
            isReorderMode={isReorderMode}
            onDragEnd={handleDragEnd}
            renderPhoto={(photo, index) => {
              const photoIndex = photos.findIndex(p => p.id === photo.id);
              return (
                <div key={photo.id} className="relative group aspect-square rounded-sm overflow-hidden bg-white/[0.06]">
                  {/* Thumbnail — click opens lightbox, or marks the photo in mark mode */}
                  <button
                    onClick={(e) => (isMarkMode ? toggleMark(photo.id, e.shiftKey) : lightbox.open(photoIndex))}
                    disabled={isDeletingMarked}
                    className={`w-full h-full block border-none p-0 bg-transparent ${isMarkMode ? 'cursor-pointer select-none' : 'cursor-zoom-in'}`}
                    aria-label={photo.filename}
                    aria-pressed={isMarkMode ? markedIds.has(photo.id) : undefined}
                  >
                    <OptimizedImage
                      src={photoUrl(photo.thumbnailPath ?? photo.storagePath)}
                      alt={photo.filename}
                      lqip={photo.lqip}
                      isLoaded={isImageLoaded(photo.id)}
                      onLoad={() => handleImageLoad(photo.id)}
                      onError={() => handleImageError(photo.id)}
                      priority={index < 6}
                      className="w-full h-full object-cover"
                      containerClassName="w-full h-full"
                    />
                  </button>
                  {/* Cover badge */}
                  {collection.coverPhotoId === photo.id && (
                    <div className="absolute top-1 left-1 bg-[linear-gradient(135deg,#3b82f6,#6366f1)] text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-tight pointer-events-none">
                      ★
                    </div>
                  )}
                  {/* Selection / label badge */}
                  {selectedPhotoIds.has(photo.id) && (() => {
                    const lbl = photoLabelMap.get(photo.id);
                    const badgeBg = lbl === 'FAVORITE' ? 'bg-amber-500' : lbl === 'REJECTED' ? 'bg-red-500' : 'bg-blue-600';
                    return (
                      <div className={`absolute top-2 right-2 w-6 h-6 rounded-full ${badgeBg} flex items-center justify-center shadow-md`}>
                        {lbl === 'FAVORITE' ? (
                          <svg className="w-3.5 h-3.5 text-white" viewBox="0 0 20 20" fill="currentColor">
                            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                          </svg>
                        ) : lbl === 'REJECTED' ? (
                          <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                    );
                  })()}
                  {/* Filename overlay for selected photos in REVIEWING */}
                  {collection.status === 'REVIEWING' && selectedPhotoIds.has(photo.id) && (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/50 to-transparent pt-6 pb-2 px-2.5 pointer-events-none">
                      <span className="block text-[11px] font-mono text-white/90 truncate leading-tight">
                        {photo.filename}
                      </span>
                    </div>
                  )}
                  {/* Mark in mark mode */}
                  {isMarkMode && (
                    <div className={`absolute inset-0 pointer-events-none ${markedIds.has(photo.id) ? 'bg-indigo-500/30 ring-4 ring-inset ring-indigo-500' : ''}`}>
                      <div className={`absolute bottom-2 right-2 w-7 h-7 rounded-md border-2 flex items-center justify-center shadow-md ${markedIds.has(photo.id) ? 'bg-indigo-500 border-indigo-500' : 'bg-black/50 border-white/80'}`}>
                        {markedIds.has(photo.id) && (
                          <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3} aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                    </div>
                  )}
                  {/* Action overlay -- visible on hover (desktop) and focus-within (keyboard/touch) */}
                  {!isMarkMode && <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex flex-col items-end justify-start gap-1 p-1 pointer-events-none">
                    {/* Delete button */}
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeletePhoto(photo.id); }}
                      title={t("collection.deletePhoto")}
                      aria-label={t("collection.deletePhoto")}
                      className="w-7 h-7 rounded-full bg-black/60 hover:bg-red-500/30 text-white/80 hover:text-red-400 flex items-center justify-center text-sm font-bold transition-colors pointer-events-auto"
                    >
                      ×
                    </button>
                    {/* Set cover button */}
                    {collection.coverPhotoId !== photo.id && (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleSetCover(photo.id); }}
                        title={t("collection.setCover")}
                        aria-label={t("collection.setCover")}
                        className="w-7 h-7 rounded-full bg-black/60 hover:bg-indigo-500/30 text-white/80 hover:text-indigo-400 flex items-center justify-center text-sm transition-colors pointer-events-auto"
                      >
                        ★
                      </button>
                    )}
                  </div>}
                </div>
              );
            }}
          />
        </Accordion>
      )}

      {isMarkMode && photos.length > 0 && (
        <>
        {/* Room to scroll the last photos above the bar */}
        <div className="h-28" aria-hidden="true" />
        <BulkDeleteBar
          markedCount={markedIds.size}
          chosenByClientCount={markedChosenByClient}
          isDeleting={isDeletingMarked}
          onMarkAll={markAll}
          onCancel={exitMarkMode}
          onBeforeConfirm={fetchSelections}
          onDelete={deleteMarked}
        />
        </>
      )}

      {!isPortfolioOnly && editedPhotos.length > 0 && ['DELIVERED', 'DOWNLOADED'].includes(collection.status) && (
        <Link
          to="/public-profile#works"
          className="flex items-center min-h-[44px] mb-3 px-5 py-3 rounded-lg bg-white/[0.04] border border-white/10 text-sm font-semibold text-indigo-300 no-underline hover:bg-white/[0.08] transition-colors"
        >
          {t('publicProfile.showCollection')}
        </Link>
      )}

      {/* ── Edited Photos Grid (DELIVERED/DOWNLOADED) ── */}
      {editedPhotos.length > 0 && ['DELIVERED', 'DOWNLOADED'].includes(collection.status) && (
        <Accordion title={t("collection.editedPhotos")} defaultOpen={true}>
          <div className={PHOTO_GRID_CLASSES}>
            {editedPhotos.map((photo, index) => (
              <div key={photo.id} className="relative group aspect-square rounded-sm overflow-hidden bg-white/[0.06]">
                <button
                  onClick={() => editedLightbox.open(index)}
                  className="w-full h-full block border-none p-0 bg-transparent cursor-zoom-in"
                  aria-label={photo.filename}
                >
                  <OptimizedImage
                    src={photoUrl(photo.thumbnailPath || photo.storagePath)}
                    alt={photo.filename}
                    lqip={photo.lqip}
                    isLoaded={isEditedLoaded(photo.id)}
                    onLoad={() => handleEditedLoad(photo.id)}
                    priority={index < 6}
                    className="w-full h-full object-cover"
                    containerClassName="w-full h-full"
                  />
                </button>
                {canAddFinals && (
                  <button
                    onClick={() => handleDeleteEditedPhoto(photo)}
                    aria-label={`${t('collection.delete')}: ${photo.filename}`}
                    className="absolute top-1.5 right-1.5 w-11 h-11 sm:w-8 sm:h-8 rounded-full bg-black/60 hover:bg-red-600 text-white flex items-center justify-center border-none cursor-pointer transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                      <path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
          </div>
        </Accordion>
      )}

      {/* ── Edited Photos Lightbox ── */}
      {editedLightbox.lightboxIndex !== null && editedPhotos[editedLightbox.lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 bg-black/92 flex items-center justify-center"
          onClick={() => editedLightbox.close()}
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              editedLightbox.prev();
            }}
            aria-label={t("collection.lightboxPrev")}
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/25 hover:bg-white/40 text-white flex items-center justify-center transition-colors z-10 border border-white/30 cursor-pointer"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <img
            src={photoUrl(editedPhotos[editedLightbox.lightboxIndex].storagePath)}
            alt={editedPhotos[editedLightbox.lightboxIndex].filename}
            className="max-w-[88vw] max-h-[88vh] object-contain rounded-[4px] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            onClick={(e) => {
              e.stopPropagation();
              editedLightbox.next();
            }}
            aria-label={t("collection.lightboxNext")}
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/25 hover:bg-white/40 text-white flex items-center justify-center transition-colors z-10 border border-white/30 cursor-pointer"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <button
            onClick={() => editedLightbox.close()}
            aria-label={t("collection.lightboxClose")}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/25 hover:bg-white/40 text-white flex items-center justify-center font-bold text-xl transition-colors z-10 border border-white/30 cursor-pointer"
          >
            ×
          </button>
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 text-white/60 text-sm select-none">
            {editedLightbox.lightboxIndex + 1} / {editedPhotos.length}
          </div>
        </div>
      )}

      {/* ── Lightbox ── */}
      {lightbox.lightboxIndex !== null && photos[lightbox.lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 bg-black/92 flex items-center justify-center"
          onClick={() => lightbox.close()}
        >
          {/* Prev arrow */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              lightbox.prev();
            }}
            aria-label={t("collection.lightboxPrev")}
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/25 hover:bg-white/40 text-white flex items-center justify-center transition-colors z-10 border border-white/30 cursor-pointer"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Image */}
          <img
            src={photoUrl(photos[lightbox.lightboxIndex].storagePath)}
            alt={photos[lightbox.lightboxIndex].filename}
            className="max-w-[88vw] max-h-[88vh] object-contain rounded-[4px] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />

          {/* Next arrow */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              lightbox.next();
            }}
            aria-label={t("collection.lightboxNext")}
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/25 hover:bg-white/40 text-white flex items-center justify-center transition-colors z-10 border border-white/30 cursor-pointer"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>

          {/* Close button */}
          <button
            onClick={() => lightbox.close()}
            aria-label={t("collection.lightboxClose")}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/25 hover:bg-white/40 text-white flex items-center justify-center font-bold text-xl transition-colors z-10 border border-white/30 cursor-pointer"
          >
            ×
          </button>

          {/* Counter */}
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 text-white/60 text-sm select-none">
            {lightbox.lightboxIndex + 1} / {photos.length}
          </div>
        </div>
      )}
    </div>
  );
}

export default CollectionDetailsPage;
