import { useState, useEffect, useCallback, useRef } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import PageHeader from "../components/PageHeader";
import SEO from "../components/SEO";
import Button from "../components/primitives/Button";
import Input from "../components/primitives/Input";
import Dropdown from "../components/primitives/Dropdown";
import CollectionCard from "../components/primitives/CollectionCard";
import CreateCollectionModal from "../components/CreateCollectionModal";
import ConfirmModal from "../components/primitives/ConfirmModal";
import BulkStatusBar from "../components/collection/BulkStatusBar";
import { useBulkStatus } from "../hooks/useBulkStatus";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../lib/api";
import { photoUrl } from "../utils/photoUrl";

const PAGE_SIZE = 12;

function CollectionsListPage() {
  const navigate = useNavigate();
  // The public profile page opens this one with { createReady: true }
  const createReady = useLocation().state?.createReady === true;
  const { t } = useTranslation();
  const { user } = useAuth();
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [fadingId, setFadingId] = useState(null);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(createReady);
  const [copySource, setCopySource] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [archiveFilter, setArchiveFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sort, setSort] = useState('createdAt_desc');
  const [activeCount, setActiveCount] = useState(0);
  const debounceRef = useRef(null);
  const lastRequest = useRef(0);
  const isArchive = archiveFilter === 'archived';

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(debounceRef.current);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [sort]);

  const isExpiredTrial = user?.plan === 'FREE_TRIAL' && user?.subscriptionStatus === 'INACTIVE';
  const isActiveTrial = user?.plan === 'FREE_TRIAL' && user?.subscriptionStatus === 'FREE_TRIAL';

  const MS_PER_DAY = 86_400_000;
  const FREE_CUMULATIVE_LIMIT = 5;
  const ACTIVE_TRIAL_LIMIT = 20;

  const graceDaysLeft = isExpiredTrial && user?.planDowngradedAt
    ? Math.max(0, 7 - Math.floor((Date.now() - new Date(user.planDowngradedAt).getTime()) / MS_PER_DAY))
    : 0;

  const cumulativeCount = user?.collectionsCreatedCount ?? 0;

  const atLimit = isExpiredTrial
    ? cumulativeCount >= FREE_CUMULATIVE_LIMIT
    : isActiveTrial
      ? activeCount >= ACTIVE_TRIAL_LIMIT
      : false;

  const showLimitBanner = isExpiredTrial || isActiveTrial;
  const limitUsed = isExpiredTrial ? cumulativeCount : activeCount;
  const limitMax = isExpiredTrial ? FREE_CUMULATIVE_LIMIT : ACTIVE_TRIAL_LIMIT;

  const totalCount = pagination?.total ?? collections.length;

  /** A refresh keeps the shown collections when it fails. */
  const fetchCollections = useCallback(async ({ isRefresh = false } = {}) => {
    const request = ++lastRequest.current;
    setLoading(true);
    const params = new URLSearchParams();
    params.set('page', page);
    params.set('limit', String(PAGE_SIZE));
    params.set('archived', isArchive ? '1' : '0');
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (sort !== 'createdAt_desc') params.set('sort', sort);

    const { data, error: fetchError } = await api.get(`/collections?${params}`);
    if (request !== lastRequest.current) return; // The tab, page or search has changed meanwhile

    if (fetchError && isRefresh) {
      toast.error(`${t('collections.error')} ${fetchError}`);
    } else if (fetchError) {
      setError(fetchError);
    } else if (data?.status === "OK") {
      setError(null);
      setCollections(data.collections);
      setPagination(data.pagination ?? null);
      if (!isArchive && !debouncedSearch) setActiveCount(data.pagination?.total ?? data.collections.length);
      // The last page can become empty after archiving
      if (data.collections.length === 0 && page > 1) setPage(Math.max(1, data.pagination?.totalPages ?? 1));
    } else {
      setError(data?.error || "An unknown error occurred.");
    }

    setLoading(false);
  }, [page, debouncedSearch, sort, isArchive, t]);

  // Saving several collections takes time, and the page or search can change meanwhile
  const latestFetch = useRef(fetchCollections);
  useEffect(() => {
    latestFetch.current = fetchCollections;
    fetchCollections();
  }, [fetchCollections]);

  const bulk = useBulkStatus({ collections, isArchive, onDone: (count) => {
    if (!isArchive) setActiveCount((prev) => Math.max(0, prev - count));
    return latestFetch.current({ isRefresh: true });
  } });

  const showTab = (tab) => {
    setArchiveFilter(tab);
    setPage(1);
  };

  const handleCreateCollection = async (collection) => {
    const createPromise = api.post('/collections', collection).then(({ data, error: postError }) => {
      if (!postError && data?.status === "OK") {
        setShowCreateModal(false);
        navigate(`/collection/${data.collection.id}`);
      } else {
        if (data?.error === 'COLLECTION_LIMIT_REACHED') {
          throw new Error(t('plans.limitReachedCollections') + ' ' + t('plans.upgradeHint'));
        }
        if (data?.error === 'CLIENT_EMAIL_INVALID') {
          throw new Error(t('collection.clientEmailInvalid'));
        }
        throw new Error(postError || t('collections.createFailed'));
      }
    });

    toast.promise(createPromise, {
      loading: t('collections.creating'),
      success: t('collections.createSuccess'),
      error: (err) => err.message,
    });

    return createPromise;
  };

  const handleDeleteCollection = (id, name) => {
    setDeleteTarget({ id, name });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    setDeletingId(id);

    const { error: deleteError } = await api.delete(`/collections/${id}`);

    if (!deleteError) {
      setDeleteTarget(null);
      setDeletingId(null);
      setFadingId(id);
      setTimeout(() => {
        setCollections((prev) => {
          const next = prev.filter((c) => c.id !== id);
          if (next.length === 0 && page > 1) {
            setPage((p) => p - 1);
          }
          return next;
        });
        setPagination((prev) => prev ? { ...prev, total: prev.total - 1 } : prev);
        setFadingId(null);
      }, 300);
      if (!isArchive) setActiveCount((prev) => Math.max(0, prev - 1));
      toast.success(t('collections.deleteCollectionSuccess'));
    } else {
      toast.error(t('collections.deleteCollectionFailed'));
      setDeletingId(null);
    }
  };

  // ── Loading skeleton ──
  if (loading && collections.length === 0) {
    return (
      <div className="font-sans max-w-6xl mx-auto">
        <div className="flex items-center justify-between pb-6 mb-6 border-b border-white/[0.08]">
          <div className="flex items-center gap-4">
            <div className="w-[52px] h-[52px] rounded-full bg-white/[0.08] animate-pulse" />
            <div className="flex flex-col gap-2">
              <div className="h-6 w-40 bg-white/[0.08] rounded animate-pulse" />
              <div className="h-3 w-56 bg-white/[0.04] rounded animate-pulse" />
            </div>
          </div>
          <div className="h-10 w-36 bg-white/[0.08] rounded-lg animate-pulse" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <div
              key={i}
              className="rounded-[10px] overflow-hidden border border-white/10"
            >
              <div
                className="aspect-[3/2] bg-white/[0.08] animate-pulse"
                style={{ animationDelay: `${i * 100}ms` }}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Error state ──
  if (error) {
    return (
      <div className="py-10 px-5 text-center font-sans text-white/50">
        <div className="inline-block px-3.5 py-3 bg-red-500/10 border border-red-500/20 rounded-[10px] text-sm text-red-400">
          {t('collections.error')} {error}
        </div>
      </div>
    );
  }

  // ── Pagination helpers ──
  const renderPagination = () => {
    if (!pagination || pagination.totalPages <= 1) return null;

    const pageNumbers = Array.from({ length: pagination.totalPages }, (_, i) => i + 1)
      .filter((p) => p === 1 || p === pagination.totalPages || Math.abs(p - page) <= 1)
      .reduce((acc, p, idx, arr) => {
        if (idx > 0 && p - arr[idx - 1] > 1) acc.push('...');
        acc.push(p);
        return acc;
      }, []);

    return (
      <div className="flex items-center justify-between mt-8 pt-4 border-t border-white/[0.06] flex-wrap gap-3">
        <span className="text-sm text-white/50">
          {t('collections.pagination.showing', {
            from: (page - 1) * PAGE_SIZE + 1,
            to: Math.min(page * PAGE_SIZE, pagination.total),
            total: pagination.total,
          })}
        </span>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="px-3 py-2 text-sm font-medium rounded-lg border border-white/10 text-white/60 hover:bg-white/[0.06] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {t('collections.pagination.prev')}
          </button>

          {pagination.totalPages > 2 ? (
            pageNumbers.map((item, idx) =>
              item === '...' ? (
                <span key={`ellipsis-${idx}`} className="px-2 text-white/30">&hellip;</span>
              ) : (
                <button
                  key={item}
                  onClick={() => setPage(item)}
                  className={`w-9 h-9 text-sm font-medium rounded-lg transition-colors ${
                    page === item
                      ? 'bg-[linear-gradient(135deg,#3b82f6,#6366f1)] text-white'
                      : 'border border-white/10 text-white/60 hover:bg-white/[0.06]'
                  }`}
                >
                  {item}
                </button>
              )
            )
          ) : (
            <span className="px-3 py-2 text-sm text-white/50">
              {t('collections.pagination.page', { page, totalPages: pagination.totalPages })}
            </span>
          )}

          <button
            onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
            disabled={page >= pagination.totalPages}
            className="px-3 py-2 text-sm font-medium rounded-lg border border-white/10 text-white/60 hover:bg-white/[0.06] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {t('collections.pagination.next')}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="font-sans max-w-6xl mx-auto">
      <SEO title={t('collections.title')} path="/collections" noindex />
      {/* ── Page Header with New Collection button ── */}
      <PageHeader
        icon="🗂️"
        title={t('collections.title')}
        subtitle={`${t('collections.collectionsCount', { count: totalCount })} · ${t('collections.subtitle')}`}
        actions={
          <Button
            variant="primary"
            onClick={() => setShowCreateModal(true)}
            disabled={atLimit}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            {t('collections.newCollection')}
          </Button>
        }
      />

      {/* ── Plan Limit Banner ── */}
      {showLimitBanner && (
        <div className={`mb-6 px-4 py-3 rounded-[10px] border text-sm ${
          isExpiredTrial
            ? 'bg-red-500/10 border-red-500/20 text-red-400'
            : atLimit
              ? 'bg-red-500/10 border-red-500/20 text-red-400'
              : 'bg-blue-400/10 border-blue-400/20 text-blue-400'
        }`}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold">
                {isExpiredTrial ? t('plans.freePlanBadge') : t('plans.trialBadge')}
              </span>
              <span>{t('plans.collectionsUsed', { used: limitUsed, limit: limitMax })}</span>
              {atLimit && !isExpiredTrial && <span>{t('plans.limitReachedCollections')}</span>}
            </div>
            <Link
              to="/payments"
              className="shrink-0 text-xs font-semibold underline hover:no-underline"
            >
              {t('plans.upgradeLink')}
            </Link>
          </div>
          {isExpiredTrial && (
            <div className="mt-2 pt-2 border-t border-red-500/10 text-xs text-red-400/80 space-y-0.5">
              <div>{t('plans.trialExpiredModal.collectionsLimit', { limit: 5, oldLimit: 20 })}</div>
              <div>{t('plans.trialExpiredModal.photosLimit', { limit: 30, oldLimit: 500 })}</div>
              <div>
                {graceDaysLeft > 0
                  ? t('plans.trialExpiredModal.selectionsGrace', { days: graceDaysLeft })
                  : t('plans.trialExpiredModal.selectionsExpired')
                }
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Active / Archived Tabs ── */}
      <div className="flex items-center gap-1 mb-6 p-1 bg-white/[0.04] border border-white/[0.08] rounded-lg w-fit">
        <button
          onClick={() => showTab('active')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
            archiveFilter === 'active'
              ? 'bg-white/[0.1] text-white'
              : 'text-white/50 hover:text-white/70'
          }`}
        >
          {t('collection.archiveActive')}
        </button>
        <button
          onClick={() => showTab('archived')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
            archiveFilter === 'archived'
              ? 'bg-white/[0.1] text-white'
              : 'text-white/50 hover:text-white/70'
          }`}
        >
          {t('collection.archiveArchived')}
        </button>
      </div>

      {/* ── Search & Sort ── */}
      <div className="flex flex-col md:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('collections.searchPlaceholder')}
            className="pl-10"
          />
        </div>
        <Dropdown
          value={sort}
          onChange={setSort}
          menuAlign="left"
          options={[
            { value: 'createdAt_desc', label: t('collections.sortNewest') },
            { value: 'createdAt_asc', label: t('collections.sortOldest') },
            { value: 'name_asc', label: t('collections.sortNameAsc') },
            { value: 'name_desc', label: t('collections.sortNameDesc') },
            { value: 'status_asc', label: t('collections.sortStatus') },
          ]}
        />
        {!bulk.isMarkMode && (
          <button
            onClick={bulk.enterMarkMode}
            disabled={!bulk.hasMarkable}
            title={bulk.hasMarkable ? undefined : t('collections.nothingToMark')}
            className="inline-flex items-center justify-center min-h-[44px] md:min-h-0 px-3 py-1.5 text-sm rounded-lg border bg-white/[0.06] text-white/70 border-white/10 hover:bg-white/[0.1] cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {t('collections.markCollections')}
          </button>
        )}
      </div>

      {/* ── Empty State (search active, no results) ── */}
      {collections.length === 0 && debouncedSearch && (
        <div className="py-20 flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full bg-white/[0.04] flex items-center justify-center mb-5">
            <svg className="w-10 h-10 text-white/30" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-white mb-2">
            {t('collections.noSearchResults')}
          </h2>
          <p className="text-sm text-white/50 max-w-sm mb-6">
            &ldquo;{debouncedSearch}&rdquo;
          </p>
          <button
            onClick={() => setSearch('')}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-white/[0.06] text-white/70 border border-white/10 hover:bg-white/[0.1] transition-colors"
          >
            {t('collections.clearSearch')}
          </button>
        </div>
      )}

      {bulk.isMarkMode && !isArchive && (
        <p className="text-sm text-white/50 mb-4">{t('collections.markHint')}</p>
      )}

      {/* ── Empty archive ── */}
      {collections.length === 0 && !debouncedSearch && isArchive && !loading && (
        <div className="py-20 text-center">
          <h2 className="text-lg font-semibold text-white mb-2">{t('collections.archiveEmptyTitle')}</h2>
          <p className="text-sm text-white/50 max-w-sm mx-auto">{t('collections.archiveEmptyDescription')}</p>
        </div>
      )}

      {/* ── Empty State ── */}
      {collections.length === 0 && !debouncedSearch && !isArchive && (
        <div className="py-20 flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full bg-indigo-500/10 flex items-center justify-center mb-5">
            <svg className="w-10 h-10 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z" />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-white mb-2">
            {t('collections.emptyTitle')}
          </h2>
          <p className="text-sm text-white/50 max-w-sm mb-6">
            {t('collections.emptyDescription')}
          </p>
          <Button variant="primary" onClick={() => setShowCreateModal(true)} disabled={atLimit}>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            {t('collections.emptyCreateBtn')}
          </Button>
        </div>
      )}

      {/* ── Collections Grid ── */}
      {collections.length > 0 && (
        <>
          <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 transition-opacity ${loading ? 'opacity-50' : ''}`}>
            {collections.map((collection) => (
              <div
                key={collection.id}
                className={`transition-all duration-300 ${fadingId === collection.id ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}`}
              >
              <CollectionCard
                id={collection.id}
                name={collection.name}
                createdAt={collection.createdAt}
                photoCount={collection.photoCount ?? 0}
                status={collection.status}
                isPortfolioOnly={Boolean(Number(collection.isPortfolioOnly))}
                deleteAt={collection.deleteAt}
                coverImageUrl={collection.coverPhotoPath ? photoUrl(collection.coverPhotoPath) : null}
                mark={bulk.isMarkMode ? {
                  isMarked: bulk.isMarked(collection.id),
                  disabled: bulk.isSaving || !bulk.isMarkable(collection),
                  onToggle: () => bulk.toggleMark(collection.id),
                } : null}
                actions={<>
                  <button
                    onClick={() => setCopySource(collection)}
                    disabled={atLimit}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-white/50 hover:text-white hover:bg-white/[0.08] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    {t('collections.duplicate')}
                  </button>
                  <button
                    onClick={() => handleDeleteCollection(collection.id, collection.name)}
                    disabled={deletingId === collection.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-white/50 hover:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    {t('collections.deleteCollection')}
                  </button>
                </>}
              />
              </div>
            ))}
          </div>

          {/* ── Pagination ── */}
          {renderPagination()}
        </>
      )}

      {bulk.isMarkMode && (
        <>
          {/* Room to scroll the last collections above the bar */}
          <div className="h-44 md:h-28" aria-hidden="true" />
          <BulkStatusBar
            count={bulk.markedCount}
            actions={bulk.actions}
            isSaving={bulk.isSaving}
            onMarkAll={bulk.markAll}
            onCancel={bulk.exitMarkMode}
            onConfirm={bulk.saveMarked}
          />
        </>
      )}

      {/* ── Create Collection Modal ── */}
      {(showCreateModal || copySource) && (
        <CreateCollectionModal
          copyFrom={copySource}
          onClose={() => { setShowCreateModal(false); setCopySource(null); }}
          onSubmit={handleCreateCollection}
          disabled={atLimit}
          initialReady={createReady}
        />
      )}

      {/* ── Delete Confirmation Modal ── */}
      {deleteTarget && (
        <ConfirmModal
          title={t('collections.deleteConfirmTitle')}
          message={t('collections.deleteConfirmMessage', { name: deleteTarget.name })}
          confirmLabel={deletingId === deleteTarget.id ? t('collections.deleting') : t('collections.deleteConfirmBtn')}
          cancelLabel={t('common.cancel')}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
          loading={deletingId === deleteTarget.id}
          variant="danger"
        />
      )}
    </div>
  );
}

export default CollectionsListPage;
