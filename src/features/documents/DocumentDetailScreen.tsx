import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Download, Eye, FilePlus2, FileText, Lock, Send } from "lucide-react-native";
import { documentsApi, errorMessage, qk, toApiError, workflowsApi } from "@/api";
import { downloadAndShare } from "@/api/files";
import {
  AppBar,
  Banner,
  Body,
  Button,
  Card,
  ConfidentialityChip,
  ConfirmSheet,
  EmptyState,
  ErrorState,
  IconTile,
  KeyValue,
  LinkText,
  Screen,
  SectionHeader,
  SkeletonList,
  StatusPill,
  Text,
  Timeline,
  toast,
} from "@/components";
import type { DocStatus, DocVersion, DocumentDetail } from "@/types/api";
import { trail } from "@/features/workflows/RequestScreen";
import { shortRef } from "@/features/workflows/rules";
import { waitingOn } from "@/features/workflows/WorkflowsScreen";
import { useSession } from "@/store/session";
import { colors, spacing } from "@/theme";
import { formatBytes, formatISTDate, formatISTDateTime } from "@/utils/format";
import { fileKind, fileName, STATUS_LABEL, TRANSITION_LABEL, visibleTransitions } from "./common";

/** Opens a version: L4 in-app only (OD-08); others download → share sheet ("Open with…"). */
export async function openVersion(doc: DocumentDetail["document"], v: DocVersion, mode: "view" | "download") {
  if (mode === "view" || doc.confidentiality === "L4") {
    router.push({ pathname: "/documents/[id]/view", params: { id: doc.id, version: String(v.version) } });
    return;
  }
  try {
    await downloadAndShare(`/documents/${doc.id}/download`, { version: v.version }, fileName(doc.title, v.mimeType), v.mimeType);
  } catch (e) {
    toast.error(errorMessage(e));
  }
}

/**
 * G-03: facts, only the next steps allowed from this status, Download, New version, latest versions.
 * G-07: while a review chain runs, the manual review buttons disappear and the chain is shown.
 */
export default function DocumentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const depts = useSession((s) => s.departments);
  const me = useSession((s) => s.user);
  const [moveTo, setMoveTo] = useState<DocStatus | null>(null);
  const [q, desk] = useQueries({
    queries: [
      { queryKey: qk.document(id), queryFn: () => documentsApi.detail(id) },
      { queryKey: qk.desk, queryFn: workflowsApi.desk },
    ],
  });
  const move = useMutation({
    mutationFn: (to: DocStatus) => documentsApi.setStatus(id, to),
    onSuccess: (_r, to) => {
      toast.success(to === "IN_REVIEW" ? "Sent for review. The approval chain has started." : `Moved to ${STATUS_LABEL[to]}`);
      setMoveTo(null);
      void qc.invalidateQueries({ queryKey: qk.documentsAll });
      void qc.invalidateQueries({ queryKey: qk.desk });
      void qc.invalidateQueries({ queryKey: qk.dashboard });
    },
    onError: (e) => {
      if (toApiError(e).status === 409) void qc.invalidateQueries({ queryKey: qk.document(id) });
    },
  });

  if (q.isLoading)
    return (
      <Screen>
        <AppBar title="Document" back />
        <Body>
          <SkeletonList />
        </Body>
      </Screen>
    );
  if (q.isError || !q.data)
    return (
      <Screen>
        <AppBar title="Document" back />
        {toApiError(q.error).status === 404 ? (
          <EmptyState tone="grey" icon={FileText} title="Document not found" message="It doesn't exist, or you can't open it." />
        ) : (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        )}
      </Screen>
    );

  const { document: doc, transitions } = q.data;
  const latest = doc.versions[0];
  const l4 = doc.confidentiality === "L4";
  const chain = desk.data
    ? [...desk.data.awaitingMine, ...desk.data.startedByMe]
        .map((r) => r.instance)
        .find((i) => i.relatedType === "Document" && i.relatedId === doc.id && i.status === "IN_PROGRESS")
    : undefined;
  const steps = visibleTransitions(doc.status, transitions);

  return (
    <Screen>
      <AppBar title="Document" back />
      <Body refreshing={q.isRefetching} onRefresh={() => (void q.refetch(), void desk.refetch())}>
        <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
          <IconTile icon={FileText} size={44} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="title" style={{ fontSize: 18 }}>
              {doc.title}
            </Text>
            <View style={{ flexDirection: "row", gap: 6 }}>
              <ConfidentialityChip level={doc.confidentiality} />
              <StatusPill status={doc.status} />
            </View>
          </View>
        </View>

        {doc.status === "IN_REVIEW" ? (
          <Banner tone="info" title={`Document approval in progress${chain ? ` (${shortRef(chain.id)})` : ""}.`} testID="review-banner">
            {chain
              ? `The status changes when the chain decides. Waiting on ${waitingOn(chain, depts)}${chain.dueAt ? `, due ${formatISTDate(chain.dueAt)}` : ""}.`
              : "The status changes when the review chain decides."}
          </Banner>
        ) : null}

        <Card>
          <KeyValue label="Department" value={doc.department?.name ?? "—"} />
          <KeyValue label="Owner" value={doc.createdBy.name} />
          <KeyValue label="Version" value={latest ? `v${latest.version} · ${formatISTDate(latest.createdAt)}` : "—"} />
          <KeyValue label="File" value={latest ? `${fileKind(latest.mimeType)} · ${formatBytes(latest.sizeBytes)}` : "—"} last />
        </Card>

        {chain ? (
          <>
            <Card>
              <Timeline items={trail(chain, depts, me?.id)} />
            </Card>
            <Button
              label="Open the request"
              icon={ArrowUpRight}
              variant="secondary"
              onPress={() => router.push(`/workflows/${chain.id}`)}
              testID="open-request"
            />
          </>
        ) : null}

        {steps.length ? (
          <>
            <Text variant="overline">NEXT STEPS</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {steps.map((t, i) => (
                <Button
                  key={t}
                  label={TRANSITION_LABEL[t]}
                  icon={t === "IN_REVIEW" || t === "PUBLISHED" ? Send : undefined}
                  variant={i === 0 ? "primary" : "secondary"}
                  onPress={() => setMoveTo(t)}
                  style={{ flexBasis: "47%", flexGrow: 1 }}
                  compact
                  testID={`move-${t}`}
                />
              ))}
            </View>
          </>
        ) : null}

        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {latest ? (
            l4 ? (
              <Button
                label="View"
                icon={Eye}
                variant="secondary"
                onPress={() => openVersion(doc, latest, "view")}
                style={{ flex: 1 }}
                compact
                testID="view-latest"
              />
            ) : (
              <Button
                label="Download"
                icon={Download}
                variant="secondary"
                onPress={() => openVersion(doc, latest, "download")}
                style={{ flex: 1 }}
                compact
                testID="download-latest"
              />
            )
          ) : null}
          {q.data.canEdit ? (
            <Button
              label="New version"
              icon={FilePlus2}
              variant="secondary"
              onPress={() => router.push(`/documents/${doc.id}/new-version`)}
              style={{ flex: 1 }}
              compact
              testID="new-version"
            />
          ) : null}
        </View>
        {latest && !l4 ? <LinkText label="Preview in the app" onPress={() => openVersion(doc, latest, "view")} /> : null}
        {l4 ? (
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <Lock size={12} color={colors.dangerDark} />
            <Text variant="caption">Confidential: view in the app only; never saved to this phone (OD-08).</Text>
          </View>
        ) : null}

        <SectionHeader
          title="Latest versions"
          right={doc.versions.length > 3 ? <LinkText label="All versions" onPress={() => router.push(`/documents/${doc.id}/versions`)} /> : undefined}
        />
        <Card padded={false}>
          {doc.versions.slice(0, 3).map((v, i, all) => (
            <View key={v.id} style={{ padding: spacing.md, borderBottomWidth: i === all.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
              <Text variant="bodyStrong">
                v{v.version} · {v.createdBy.name} · {formatISTDateTime(v.createdAt)}
              </Text>
              <Text variant="caption">
                {v.changeNote ? `“${v.changeNote}” · ` : ""}
                {fileKind(v.mimeType)} {formatBytes(v.sizeBytes)}
              </Text>
            </View>
          ))}
        </Card>
        <LinkText label="Version history →" onPress={() => router.push(`/documents/${doc.id}/versions`)} />
      </Body>

      <ConfirmSheet
        visible={!!moveTo}
        onClose={() => (move.reset(), setMoveTo(null))}
        onConfirm={() => moveTo && move.mutate(moveTo)}
        tone={moveTo === "ARCHIVED" ? "destructive" : "primary"}
        title={moveTo ? `${TRANSITION_LABEL[moveTo]}?` : ""}
        message={
          moveTo === "IN_REVIEW"
            ? "This starts the document approval chain at once. While it runs, the chain's decisions move the document."
            : moveTo
              ? `${doc.title} moves from ${STATUS_LABEL[doc.status]} to ${STATUS_LABEL[moveTo]}.`
              : ""
        }
        confirmLabel={moveTo ? TRANSITION_LABEL[moveTo] : ""}
        loading={move.isPending}
        error={move.isError ? errorMessage(move.error) : null}
        testID="move-sheet"
      />
    </Screen>
  );
}

/** G-04: versions never change; each keeps its file, editor, time and note. Downloads are audited. */
export function VersionsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [q] = useQueries({ queries: [{ queryKey: qk.document(id), queryFn: () => documentsApi.detail(id) }] });
  const doc = q.data?.document;
  return (
    <Screen>
      <AppBar title="Versions" subtitle={doc?.title} back />
      <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        {q.isLoading ? (
          <SkeletonList />
        ) : !doc ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : (
          <>
            <Card>
              <Timeline
                items={doc.versions.map((v) => ({
                  title: `v${v.version} · ${v.createdBy.name} · ${formatISTDateTime(v.createdAt)}`,
                  caption: `${v.changeNote ? `“${v.changeNote}” · ` : ""}${fileKind(v.mimeType)} ${formatBytes(v.sizeBytes)}`,
                  state: "done" as const,
                }))}
              />
            </Card>
            {doc.versions.map((v) => (
              <Button
                key={v.id}
                label={`${doc.confidentiality === "L4" ? "View" : "Download"} v${v.version}`}
                icon={doc.confidentiality === "L4" ? Eye : Download}
                variant="secondary"
                compact
                onPress={() => openVersion(doc, v, "download")}
                testID={`version-${v.version}`}
              />
            ))}
            <Banner tone="grey">Old versions keep their original file. Nobody can edit or delete a version.</Banner>
          </>
        )}
      </Body>
    </Screen>
  );
}
