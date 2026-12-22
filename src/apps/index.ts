import type { AppDef } from "../kernel";
import bixby from "./bixby";
import brief from "./brief";
import browser from "./browser";
import calculator from "./calculator";
import calendar from "./calendar";
import camera from "./camera";
import clock from "./clock";
import contacts from "./contacts";
import files from "./files";
import gallery from "./gallery";
import health from "./health";
import maps from "./maps";
import messages from "./messages";
import music from "./music";
import notes from "./notes";
import phone from "./phone";
import recorder from "./recorder";
import reminder from "./reminder";
import settings from "./settings";
import smartthings from "./smartthings";
import store from "./store";
import themes from "./themes";
import tips from "./tips";
import wallet from "./wallet";
import weather from "./weather";

/** Every app shipped with the system image. Installing from the store only toggles visibility. */
export const apps: AppDef[] = [bixby, brief, browser, calculator, calendar, camera, clock, contacts, files, gallery, health, maps, messages, music, notes, phone, recorder, reminder, settings, smartthings, store, themes, tips, wallet, weather];
