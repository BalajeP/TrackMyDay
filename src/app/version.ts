import releaseManifest from './release-notes.json';

export type ReleaseChangeType = 'feature' | 'improvement' | 'fix';

export interface ReleaseChangeItem {
  type: ReleaseChangeType;
  title: string;
  description: string;
}

export interface ReleaseEntry {
  version: string;
  releasedAt: string;
  title: string;
  summary: string;
  changes: ReleaseChangeItem[];
}

export interface ReleaseManifest {
  currentVersion: string;
  releaseName: string;
  releases: ReleaseEntry[];
}

export const RELEASE_MANIFEST = releaseManifest as ReleaseManifest;
export const APP_VERSION: string = RELEASE_MANIFEST.currentVersion;
export const APP_RELEASE_NAME: string = RELEASE_MANIFEST.releaseName;
export const APP_RELEASES: ReleaseEntry[] = RELEASE_MANIFEST.releases;
