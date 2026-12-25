import type { Alert, HeldReport, HistoryRow, Lang, Place, PriceRow, ReportInput, SubmitResult } from './types';

export type Backend = {
  demo: boolean;
  getPrices(place: Place): Promise<PriceRow[]>;
  getHistory(place: Place, commodityId: number): Promise<HistoryRow[]>;
  townAt(lat: number, lng: number): Promise<string | null>;
  submit(report: ReportInput): Promise<SubmitResult>;
  getAlerts(): Promise<Alert[]>;
  setAlert(alert: Alert): Promise<void>;
  removeAlert(townCode: string, commodityId: number): Promise<void>;
  saveProfile(profile: { language?: Lang; home_town?: string; push_token?: string }): Promise<void>;
  isModerator(): Promise<boolean>;
  heldReports(): Promise<(HeldReport & { photoUrl: string | null })[]>;
  moderate(reportId: number, approve: boolean, ban: boolean): Promise<void>;
  deleteAccount(): Promise<void>;
};
