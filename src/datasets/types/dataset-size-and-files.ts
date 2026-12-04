// How a dataset's size and number of files are updated when its
// (orig)datablocks are created, updated or deleted
export enum DatasetSizeAndFilesUpdateMode {
  // Default. Adds the changed block's size and number of files to the dataset.
  Increment = "increment",
  // Sums the size and number of files of all the dataset's blocks and replaces
  // the dataset's values. Always correct, but slower with many blocks.
  Recompute = "recompute",
  // The dataset's size and number of files are not computed or used.
  None = "none",
}

// Dataset fields that only the (orig)datablocks set. Values sent in a dataset
// POST, PATCH or PUT are ignored.
export const DATASET_SIZE_AND_FILES_FIELDS = [
  "size",
  "numberOfFiles",
  "packedSize",
  "numberOfFilesArchived",
] as const;

// Dataset fields updated by origdatablocks (size, numberOfFiles) and by
// datablocks (packedSize, numberOfFilesArchived)
export type DatasetSizeKeys =
  | { size: "size"; numberOfFiles: "numberOfFiles" }
  | { size: "packedSize"; numberOfFiles: "numberOfFilesArchived" };
