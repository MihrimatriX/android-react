import { create } from "zustand";
import { fileStamp, pick } from "../kernel/i18n";
import { writeFile } from "../kernel/fs";
import { notify, SYSTEM } from "../kernel/notifications";
import { play } from "../kernel/sound";
import { toast } from "../kernel/system";
import { S } from "./strings";

/** Screen recorder: the browser asks which tab or window to capture and the video lands in the gallery. */
export const useScreenRecorder = create(() => ({ recording: false }));

let recorder: MediaRecorder | undefined;

async function save(chunks: Blob[]): Promise<void> {
  useScreenRecorder.setState({ recording: false });
  play("stop");
  const video = new Blob(chunks, { type: "video/webm" });
  if (!video.size) return;
  const path = `/DCIM/Screen recordings/Screen_Recording_${fileStamp()}.webm`;
  await writeFile(path, video);
  notify(SYSTEM, { channel: "screenshots", icon: "screen_record", title: pick(S.recordingSaved), intent: { action: "VIEW", type: "video/webm", data: path }, actions: [{ label: pick(S.shareVia), icon: "share", intent: { action: "SEND", type: "video/webm", data: path } }] });
}

export async function toggleScreenRecorder(): Promise<void> {
  if (recorder) return recorder.stop();
  if (!navigator.mediaDevices?.getDisplayMedia) return toast(pick(S.recorderUnsupported));
  // Refusing the browser's own picker is a normal way out, not an error.
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true, preferCurrentTab: true } as DisplayMediaStreamOptions).catch(() => null);
  if (!stream) return;
  const chunks: Blob[] = [];
  const active = new MediaRecorder(stream);
  recorder = active;
  active.ondataavailable = event => chunks.push(event.data);
  active.onstop = () => {
    recorder = undefined;
    for (const track of stream.getTracks()) track.stop();
    void save(chunks).catch(() => toast(pick(S.recordingFailed)));
  };
  stream.getVideoTracks()[0]?.addEventListener("ended", () => active.state !== "inactive" && active.stop());
  active.start(1000);
  play("start");
  useScreenRecorder.setState({ recording: true });
}
