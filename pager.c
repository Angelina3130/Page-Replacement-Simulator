#include <stdio.h>
#include <stdlib.h>

#define MAX_REF 1000
#define MAX_FRAMES 50

int isInFrames(int frames[], int f, int page) {
    for (int i = 0; i < f; i++) if (frames[i] == page) return i;
    return -1;
}

void printFramesRow(int frames[], int f) {
    for (int i = 0; i < f; i++) {
        if (frames[i] == -1) printf("  - ");
        else printf("%3d ", frames[i]);
    }
}

// ---------- FIFO ----------
void simulateFIFO(int ref[], int n, int f, int showTable) {
    int frames[MAX_FRAMES];
    for (int i = 0; i < f; i++) frames[i] = -1;

    int pointer = 0, faults = 0, hits = 0;

    if (showTable) {
        printf("\n--- FIFO (frames=%d) ---\n", f);
        printf("Ref | Frames                      | Result\n");
        printf("----+-------------------------------------\n");
    }

    for (int i = 0; i < n; i++) {
        int page = ref[i];
        int idx = isInFrames(frames, f, page);

        if (idx != -1) {
            hits++;
            if (showTable) {
                printf("%3d | ", page);
                printFramesRow(frames, f);
                printf(" | Hit\n");
            }
        } else {
            faults++;
            frames[pointer] = page;
            pointer = (pointer + 1) % f;

            if (showTable) {
                printf("%3d | ", page);
                printFramesRow(frames, f);
                printf(" | Fault\n");
            }
        }
    }

    double rate = (n == 0) ? 0.0 : (double)faults / n;
    printf("\nFIFO Results (frames=%d): Faults=%d, Hits=%d, Fault Rate=%.4f\n",
           f, faults, hits, rate);
}

// ---------- LRU ----------
void simulateLRU(int ref[], int n, int f, int showTable) {
    int frames[MAX_FRAMES];
    int lastUsed[MAX_FRAMES]; // stores last index used for each frame slot

    for (int i = 0; i < f; i++) { frames[i] = -1; lastUsed[i] = -1; }

    int faults = 0, hits = 0;

    if (showTable) {
        printf("\n--- LRU (frames=%d) ---\n", f);
        printf("Ref | Frames                      | Result\n");
        printf("----+-----------------------------+--------\n");
    }

    for (int i = 0; i < n; i++) {
        int page = ref[i];
        int idx = isInFrames(frames, f, page);

        if (idx != -1) {
            hits++;
            lastUsed[idx] = i;
            if (showTable) {
                printf("%3d | ", page);
                printFramesRow(frames, f);
                printf(" | Hit\n");
            }
        } else {
            faults++;

            // find empty slot first
            int replace = -1;
            for (int k = 0; k < f; k++) {
                if (frames[k] == -1) { replace = k; break; }
            }

            // if no empty, replace least recently used (smallest lastUsed)
            if (replace == -1) {
                replace = 0;
                for (int k = 1; k < f; k++) {
                    if (lastUsed[k] < lastUsed[replace]) replace = k;
                }
            }

            frames[replace] = page;
            lastUsed[replace] = i;

            if (showTable) {
                printf("%3d | ", page);
                printFramesRow(frames, f);
                printf(" | Fault\n");
            }
        }
    }

    double rate = (n == 0) ? 0.0 : (double)faults / n;
    printf("\nLRU Results (frames=%d): Faults=%d, Hits=%d, Fault Rate=%.4f\n",
           f, faults, hits, rate);
}

// ---------- OPTIMAL ----------
int nextUseIndex(int ref[], int n, int start, int page) {
    for (int i = start; i < n; i++) {
        if (ref[i] == page) return i;
    }
    return 1000000000; // "infinite" if never used again
}

void simulateOPT(int ref[], int n, int f, int showTable) {
    int frames[MAX_FRAMES];
    for (int i = 0; i < f; i++) frames[i] = -1;

    int faults = 0, hits = 0;

    if (showTable) {
        printf("\n--- OPTIMAL (frames=%d) ---\n", f);
        printf("Ref | Frames                      | Result\n");
        printf("----+-----------------------------+--------\n");
    }

    for (int i = 0; i < n; i++) {
        int page = ref[i];
        int idx = isInFrames(frames, f, page);

        if (idx != -1) {
            hits++;
            if (showTable) {
                printf("%3d | ", page);
                printFramesRow(frames, f);
                printf(" | Hit\n");
            }
        } else {
            faults++;

            // empty slot first
            int replace = -1;
            for (int k = 0; k < f; k++) {
                if (frames[k] == -1) { replace = k; break; }
            }

            // if no empty, replace page used farthest in future (or never)
            if (replace == -1) {
                int farthest = -1;
                int farthestIdx = -1;

                for (int k = 0; k < f; k++) {
                    int nu = nextUseIndex(ref, n, i + 1, frames[k]);
                    if (nu > farthest) {
                        farthest = nu;
                        farthestIdx = k;
                    }
                }
                replace = farthestIdx;
            }

            frames[replace] = page;

            if (showTable) {
                printf("%3d | ", page);
                printFramesRow(frames, f);
                printf(" | Fault\n");
            }
        }
    }

    double rate = (n == 0) ? 0.0 : (double)faults / n;
    printf("\nOPT Results (frames=%d): Faults=%d, Hits=%d, Fault Rate=%.4f\n",
           f, faults, hits, rate);
}

// ---------- Main ----------
int main() {
    int n, ref[MAX_REF];
    int numFrameSizes, frameSizes[MAX_FRAMES];
    int showTable;

    printf("Enter number of references (<= %d): ", MAX_REF);
    scanf("%d", &n);

    printf("Enter reference string (%d integers):\n", n);
    for (int i = 0; i < n; i++) scanf("%d", &ref[i]);

    printf("How many different frame sizes to test? ");
    scanf("%d", &numFrameSizes);

    printf("Enter the frame sizes:\n");
    for (int i = 0; i < numFrameSizes; i++) scanf("%d", &frameSizes[i]);

    printf("Show step-by-step frame table? (1=Yes, 0=No): ");
    scanf("%d", &showTable);

    for (int i = 0; i < numFrameSizes; i++) {
        int f = frameSizes[i];
        if (f <= 0 || f > MAX_FRAMES) {
            printf("\nSkipping invalid frame size: %d\n", f);
            continue;
        }

        simulateFIFO(ref, n, f, showTable);
        simulateLRU(ref, n, f, showTable);
        simulateOPT(ref, n, f, showTable);

        printf("\n====================================================\n");
    }

    return 0;
}
