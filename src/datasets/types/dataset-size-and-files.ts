// How a dataset's size and number of files follow its (orig)datablocks,
// set with DATASET_SIZE_AND_FILES_UPDATE_MODE:
// increment: add each block change's difference (default, cheap)
// recompute: sum all blocks of the dataset after each change (robust, loads every block)
// none: leave the dataset's values as they are
export const DATASET_SIZE_AND_FILES_UPDATE_MODES = [
  "increment",
  "recompute",
  "none",
] as const;

export type DatasetSizeAndFilesUpdateMode =
  (typeof DATASET_SIZE_AND_FILES_UPDATE_MODES)[number];

// The dataset fields that origdatablocks and datablocks update
export type DatasetSizeKeys =
  | { size: "size"; numberOfFiles: "numberOfFiles" }
  | { size: "packedSize"; numberOfFiles: "numberOfFilesArchived" };
