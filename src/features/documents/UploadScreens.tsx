import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, FolderOpen, Paperclip, Upload } from "lucide-react-native";
import { checkUpload, documentsApi, errorMessage, MAX_UPLOAD_BYTES, qk, type UploadFile } from "@/api";
import {
  AppBar,
  Banner,
  Body,
  Button,
  Card,
  ErrorState,
  OptionSheet,
  PinnedBottomAction,
  Screen,
  SelectField,
  SkeletonList,
  Text,
  TextField,
  toast,
} from "@/components";
import type { Level } from "@/types/api";
import { colors, radius, spacing } from "@/theme";
import { formatBytes } from "@/utils/format";
import { LEVEL_INFO } from "@/utils/text";

/** Pick from files or take a photo (camera). Returns null if cancelled. */
async function pickFile(source: "files" | "camera"): Promise<UploadFile | null> {
  if (source === "camera") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      toast.error("Camera permission is off. Turn it on in the phone's settings.");
      return null;
    }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7 });
    const a = r.canceled ? null : r.assets[0];
    if (!a) return null;
    return { uri: a.uri, name: a.fileName ?? `scan-${Date.now()}.jpg`, mimeType: a.mimeType ?? "image/jpeg", size: a.fileSize ?? 0 };
  }
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  return { uri: a.uri, name: a.name, mimeType: a.mimeType ?? "application/octet-stream", size: a.size ?? 0 };
}

function FilePickerCard({ file, onPick, testID }: { file: UploadFile | null; onPick: (f: UploadFile) => void; testID?: string }) {
  const [error, setError] = useState<string | null>(null);
  const choose = async (source: "files" | "camera") => {
    const f = await pickFile(source);
    if (!f) return;
    const err = checkUpload(f);
    setError(err);
    if (!err) onPick(f);
  };
  return (
    <View style={{ gap: spacing.sm }} testID={testID}>
      {file ? (
        <Card style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Paperclip size={18} color={colors.muted} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {file.name}
            </Text>
            <Text variant="caption">
              {formatBytes(file.size)} of {formatBytes(MAX_UPLOAD_BYTES).replace(".0", "")}
            </Text>
          </View>
          <Pressable onPress={() => choose("files")} hitSlop={10}>
            <Text variant="captionStrong" color={colors.primary700}>
              Change
            </Text>
          </Pressable>
        </Card>
      ) : (
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <Button label="Choose file" icon={FolderOpen} variant="secondary" onPress={() => choose("files")} style={{ flex: 1 }} testID="choose-file" />
          <Button label="Camera" icon={Camera} variant="secondary" onPress={() => choose("camera")} style={{ flex: 1 }} />
        </View>
      )}
      {error ? (
        <Banner tone="red" testID="file-error">
          {error}
        </Banner>
      ) : (
        <Text variant="caption">Up to 10 MB. PDF, Office, CSV, TXT or an image. The server checks the type.</Text>
      )}
    </View>
  );
}

/**
 * G-05: file (or camera), title, department and who can open it (L1–L4 with their meanings, L2 by
 * default). Upload stays disabled until everything is valid; the server re-checks size and type.
 */
export function UploadScreen() {
  const qc = useQueryClient();
  const lists = useQuery({ queryKey: qk.documents({}), queryFn: () => documentsApi.list({}) });
  const [file, setFile] = useState<UploadFile | null>(null);
  const [title, setTitle] = useState("");
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [level, setLevel] = useState<Level>("L2");
  const [picker, setPicker] = useState(false);
  const depts = lists.data?.uploadDepartments ?? [];
  const ready = !!file && title.trim().length > 0 && title.trim().length <= 200 && !!departmentId;

  const m = useMutation({
    mutationFn: () => documentsApi.upload({ title: title.trim(), departmentId: departmentId!, confidentiality: level }, file!),
    onSuccess: (r) => {
      toast.success("Document uploaded");
      void qc.invalidateQueries({ queryKey: qk.documentsAll });
      void qc.invalidateQueries({ queryKey: qk.dashboard });
      router.replace(`/documents/${r.id}`);
    },
  });

  return (
    <Screen>
      <AppBar title="Upload document" close={() => router.back()} />
      <Body>
        {lists.isLoading ? (
          <SkeletonList rows={2} />
        ) : lists.isError ? (
          <ErrorState message={errorMessage(lists.error)} onRetry={() => void lists.refetch()} />
        ) : (
          <>
            {m.isError ? (
              <Banner tone="red" testID="upload-error">
                {errorMessage(m.error)}
              </Banner>
            ) : null}
            <FilePickerCard
              file={file}
              onPick={(f) => {
                setFile(f);
                if (!title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
              }}
            />
            <TextField label="Title" required value={title} onChangeText={setTitle} maxLength={200} testID="upload-title" />
            <SelectField label="Department" required value={depts.find((d) => d.id === departmentId)?.name} onPress={() => setPicker(true)} />
            <Text variant="captionStrong" color={colors.ink2}>
              Who can open it <Text style={{ color: colors.danger }}>*</Text>
            </Text>
            {LEVEL_INFO.map((l) => {
              const on = level === l.level;
              return (
                <Pressable
                  key={l.level}
                  onPress={() => setLevel(l.level)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  testID={`level-${l.level}`}
                  style={{
                    flexDirection: "row",
                    gap: 10,
                    padding: spacing.md,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: on ? colors.primary500 : colors.border,
                    backgroundColor: on ? colors.primary50 : colors.surface,
                  }}
                >
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      borderWidth: 2,
                      borderColor: on ? colors.primary500 : colors.borderStrong,
                      alignItems: "center",
                      justifyContent: "center",
                      marginTop: 1,
                    }}
                  >
                    {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary500 }} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong" color={l.level === "L4" ? colors.dangerDark : undefined}>
                      {l.label}
                    </Text>
                    <Text variant="caption">{l.description}</Text>
                  </View>
                </Pressable>
              );
            })}
          </>
        )}
      </Body>
      <PinnedBottomAction>
        <Button label="Upload" icon={Upload} onPress={() => m.mutate()} disabled={!ready} loading={m.isPending} style={{ flex: 1 }} testID="upload-submit" />
      </PinnedBottomAction>
      <OptionSheet
        visible={picker}
        onClose={() => setPicker(false)}
        title="Department"
        searchable
        value={departmentId}
        options={depts.map((d) => ({ value: d.id, label: `${d.number} · ${d.name}` }))}
        onSelect={(v) => (setDepartmentId(v), setPicker(false))}
      />
    </Screen>
  );
}

/** G-06: the change note is required, so every version says what changed. Published → Revised. */
export function NewVersionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: qk.document(id), queryFn: () => documentsApi.detail(id) });
  const [file, setFile] = useState<UploadFile | null>(null);
  const [note, setNote] = useState("");
  const doc = q.data?.document;
  const next = (doc?.currentVersion ?? 0) + 1;
  const noteOk = note.trim().length >= 3;
  const m = useMutation({
    mutationFn: async () => {
      const r = await documentsApi.newVersion(id, note.trim(), file!);
      // The backend keeps the status on a new version; the design says Published → Revised, so the app
      // makes that allowed move right after (two calls, not atomic: API_CONTRACT gap G-25).
      if (doc?.status === "PUBLISHED") {
        try {
          await documentsApi.setStatus(id, "REVISED");
        } catch {
          toast.error("New version saved, but the status could not be moved to Revised. Do it from the document.");
        }
      }
      return r;
    },
    onSuccess: (r) => {
      toast.success(`v${r.version} uploaded`);
      void qc.invalidateQueries({ queryKey: qk.documentsAll });
      router.back();
    },
  });
  return (
    <Screen>
      <AppBar title="New version" subtitle={doc ? `${doc.title} · now v${doc.currentVersion}` : undefined} close={() => router.back()} />
      <Body>
        {m.isError ? <Banner tone="red">{errorMessage(m.error)}</Banner> : null}
        <FilePickerCard file={file} onPick={setFile} />
        <TextField
          label="What changed?"
          required
          multiline
          value={note}
          onChangeText={setNote}
          error={note && !noteOk ? "Change note is required (at least 3 characters)" : null}
          testID="change-note"
        />
        <Banner tone="info">{`This becomes v${next}.${doc?.status === "PUBLISHED" ? " The document is Published, so it moves to Revised until reviewed again." : ""} The old version and its file stay as they were.`}</Banner>
      </Body>
      <PinnedBottomAction>
        <Button
          label={`Upload v${next}`}
          icon={Upload}
          onPress={() => m.mutate()}
          disabled={!file || !noteOk}
          loading={m.isPending}
          style={{ flex: 1 }}
          testID="upload-version"
        />
      </PinnedBottomAction>
    </Screen>
  );
}
