# What publishing verifies

The engine compares the decoded candidate with two references from the same run, before renaming it. It also verifies the run identifier in the candidate and in the timeline (`linea`), the SHA-256 fingerprints of the references, that the candidate does not change while it is being verified, the format, a 1:1 pixel aspect ratio (or none declared), that there is no rotation, mirroring, cropping or projection metadata, PTS, frame and sample counts, integrated loudness, peak, and the sync of the three demo marks. If a check fails, or space runs out while writing the reference, the master is not replaced.

The reference describes what the compositor produced. An error that is already in the composition or in the mix can pass. Bit-for-bit equality, text legibility, and authenticity against someone who can rewrite all the references and the candidate at once are not guaranteed.

The engine detects accidental changes to its files while it works, but it does not protect against another program that deliberately writes into its folder and ignores the lock. Before changing the indicator (`aprobado.json`) it recomputes the fingerprints of each output and does not publish if any differs from the one taken when it was verified.

## Image

In each frame, the R, G and B values of each 8×8 pixel cell are averaged. The engine computes Y, Cb and Cr with limited-range BT.709, rounding once per channel. Luma uses 0.2126 R + 0.7152 G + 0.0722 B. Y codes go from 16 to 235 and chroma codes from 16 to 240. The result is compared with the decoded plane, downscaled by area to 240×135 or 135×240, with the three components at the same resolution.

The root mean square (RMS) of the errors is taken in each region of 16×16 cells (128×128 pixels). The last region is shifted inward to include the bottom or right edge without reducing the evaluated area. A single region of a single channel of one frame above the limit is enough to block. The temporal luma comparison with neighboring frames is also kept when they differ by more than three levels in some cell. Up to three per side are considered at 24, 25 and 30 fps, five at 50 fps and six at 60 fps. A still frame repeated in place of an identical one cannot be told apart by content.

In a still scene, the steps of the zoom punch (`golpe`) get smaller and smaller, down to about a tenth of a pixel. Where a step barely changes the picture, the encoder kept most of the frame before it, so a correct video could look more like its neighbor than like its own reference and be rejected with `IMAGEN_ORDEN`. Not released yet (0.4.0 does not do this): one frame of each `golpe` is now encoded as a key frame, which does not start from the frame before. It is the later frame of the pair that changes the least in the whole zoom, among those that the order rule compares, which are not always two frames in a row, and it is found by drawing the zoom before encoding. In detailed images it is usually near the end. In smooth or low-contrast images the last steps change too little to be compared, and it can be in the middle: in 29 of 36 smooth textures it was four frames or more before the end. There the key frame adds size and a change of sharpness during the zoom, also in videos that were already approved without it. All 36 of those videos were approved, with 0.224 as the highest value. The limit did not change. The key frame was measured in 100 correct videos and 300 with a repeated, delayed or swapped frame, made with 32 images drawn by code to be hard to order, in both formats, at 30 and 60 fps. The value is 0 for the expected frame and 1 for its neighbor, and the check rejects from 0.5:

| | Correct videos approved | Highest correct value | Faults rejected | Lowest fault value |
|---|---:|---:|---:|---:|
| Before | 15 of 100 | 0.635 | 300 of 300 | 0.542 |
| With the key frame | 100 of 100 | 0.308 | 300 of 300 | 0.703 |

In another set of images, 6 of 8 repeated frames at 60 fps passed without a warning, with values from 0.417 to 0.473. With the key frame all 8 are rejected, from 0.766 up. With a title or captions over two of the images, at 24, 25, 30, 50 and 60 fps, 35 of 76 correct videos were approved before and all 76 with the key frame, with 0.287 as the highest value of any pair compared. Other steps that are nearly still, such as a text coming in after the zoom or a clip with `golpe`, do not get a key frame and were not measured.

Scenes with movement use another order rule, because compression leaves sharp edges up to half a pixel away from their place and a good frame can look like its neighbor. A pair of frames is compared only when some cell differs by more than 13 levels, and only the cells that differ by more than two levels count. These are levels of luma (Y); color does not take part in the order. If no neighbor on one side differs that much, the check goes on to the nearest frame of the scene that does, up to 30 frames and never more than one second away. That keeps at most 61 references in memory, about 6 MB.

Each comparison measures how many frames the image has shifted toward the other frame, and rejects from half the distance between them, up to a cap. From the fourth frame on it also rejects a shift the other way, which matters at the start and end of a scene. The numbers were chosen with eleven images at 1 %/s, and the table shows that measurement:

| Distance to the other frame | fps | Limit in frames | Fault assumed to pass | Worst good frame | Smallest shift measured in a fault |
|---|---|---|---|---|---|
| 1 frame | all | 0.5 | 0 | 0.07 at 30 fps, no pairs at 60 | all faults of 3 frames detected |
| 2 | all | 1 | 1 | 0.11 at 30 fps, 0.08 at 60 | same |
| 3 | all | 1.5 | 1 | 0.15 at 30 fps, 0.13 at 60 | same |
| 4 | all | 2 | 2 | 0.20 at 30 fps, 0.23 at 60 | same |
| 5 to 16 | all | 2.5 | 2, and 3 from 13 frames on | 0.91 at 30 fps, 1.15 at 60 | same |
| 17 to 30 | 30 | 3.2 | 9 | 1.60 | 2.75 with 5 frames, 4.86 with 10; 6 to 9 not measured |
| 17 to 30 | 60 | 4.4 | 4 | 2.18 | 4.64 with 5 frames |
| 17 to 30 (24 at 24 fps, 25 at 25) | 24, 25, 50 | 4.4 | 9 | not measured | not measured |
| 31 or more | 60 | not compared | any | 5.26 | |

The last frame of a video often measures worse than the rest. It has no exception.

The table was measured before the deblocking filter was turned off and the image reduction changed. With both changes, the same limits were measured at 2 and 3 %/s, at 24, 25, 30, 50 and 60 fps, on Linux and Windows: 960 videos of three seconds from twelve images drawn by code, zooming in and traveling right in both formats. No good video was rejected. The worst good frame reached 64 % of its limit, at 60 fps. No fault that passed was longer than the report says:

- In fully checked parts, every freeze or delay of three frames or more was detected.
- In doubtful parts, 1236 of 1436 faults of three frames were detected, 1378 of 1456 of four, 1484 of 1486 of five, and all from six on. These counts add the order check and the RMS limits below. The order check alone detected 1232, 1350 and 1484.
- In blind parts the order detects almost nothing, and most faults of up to ten frames pass.

The report counts three frames, not two, when the nearest frame to compare with is 13 to 16 away, because compression can make that shift measure less than the limit of 2.5. At 3 %/s and 50 fps, in an image of faint shapes and in a texture, some freezes of three frames measured 2.48 and 2.44 against a frame 13 away and passed. Others in the same videos were rejected.

An image with little contrast was also measured with movement and the zoom punch together: 80 videos of four images at 2 %/s. All the good ones were approved. In three of the images, every freeze of two frames or more that started during the punch was detected. In the fourth, a blurred fog, the order detected none and the RMS limits only some: 36 of 60 freezes of four frames. The report marks that whole scene as not checked.

The faults were made by reordering decoded frames, without encoding them again. Speeds above 3 %/s are not measured.

This rule detects less than the one for still scenes. The report has one entry in `orden` for each scene with movement:

- `comparados` and `sinComparar`: pairs of frames compared, and neighbors that were not.
- `ciegos`: the parts with no frame to compare with, as in a smooth gradient or fog, where the RMS limits below do not catch every shift of three frames or more either. Most swaps, freezes and delays go unnoticed there. With nothing to order by, every wrong frame counts, also one that differs only in color or not at all. A fault that touches a blind part, or a doubtful one with `mas`, can go on past its edges, so the numbers of the rest of the scene do not limit that fault. Each has `inicio` and `fin` in frames and `desde` and `hasta` in seconds of the video.
- `dudosos`: the parts where a fault of more than two frames can pass both the order rule and the RMS limits. Color counts here too: a frame is doubtful when the order rule, which looks only at luma, can miss a shift of more than two frames, and then every shift that both rules can miss counts if some cell differs by more than three levels of Y, Cb or Cr. Smaller differences are taken as not visible. `escapan` is the longest one, in frames, and `segundos` the same in seconds. With `mas: true` it can be that long or longer, as in every doubtful part next to a blind one.
- `escapan`: in the rest of the scene, how many frames late or early the image could be and still pass. This number and `verificado` count only changes in luma: where the order rule sees every luma change of more than two frames, a longer fault that changes only the color can pass within the RMS limits without a warning.
- `verificado`: `"todo"` without blind or doubtful parts, `"en parte"` with some, `"nada"` if the whole scene is blind. `"todo"` covers shifts of up to 30 frames (24 at 24 fps, 25 at 25). It does not count a wrong frame when no cell differs from the right one by more than three levels of luma (Y), as in still scenes, except in the blind and doubtful frames described above.

`escapan` is computed from the references of each scene. For each frame, the engine asks whether the rule would reject another frame of the scene shown in its place, for every shift up to 30 frames either way (24 at 24 fps, 25 at 25). The order rule is never trusted to see less than the table says, because compression makes a shift measure shorter. A shift that the order rule can miss is still left out when the references of the two frames differ by more than twice an RMS limit in some region: a picture within the limit of one of them is then over the limit of the other, and `IMAGEN_DETALLE` rejects it. This assumes that the wrong frame was itself encoded within the limits. The longest shift that remains is reported. A longer freeze goes through every shift on its way, so it falls in a part marked `mas`. A sudden jump to a frame farther than that, with none in between, is not reviewed, and neither is a frame from another scene.

A video with blind or doubtful parts is still approved. The engine warns with `ORDEN_SIN_VERIFICAR` and says from which second to which. The RMS limits below apply to every scene.

The RMS limits are **1.55 for Y and 3.60 for Cb and Cr**. When the candidate is downscaled, the chroma centers are set at half a sample on both axes (`in_h_chr_pos=128:in_v_chr_pos=128`). Without that adjustment, even with lossless x264 the maximum error on saturated edges reached 3.50 and 4.02 in Cb and Cr.

The engine encodes with x264's deblocking filter off (`no-deblock=1`). With the filter on, the hard edges of large letters blurred while they came in: 8 of 90 text cards went over the Y limit, up to 1.90. Without it, none did and the worst was 0.97. A softer filter (`deblock=-3,-3`) reached 1.41. Those cards were measured on a separate branch, with the filter as the only change and the large letters of [#71](https://github.com/federicoomartinok/shorts-engine/pull/71).

The demo was measured in both formats, with the same results on Linux and Windows. The table shows the format closest to being misjudged: the highest values of the two rows that must pass, and the lowest of the three that must fail.

| Check in FFmpeg 9.1 | Y | Cb | Cr |
|---|---:|---:|---:|
| Faithful demo | 0.78 | 1.03 | 1.15 |
| Demo re-encoded with x264 veryfast CRF 16 | 1.44 | 1.32 | 1.43 |
| Saturated edges, x264 lossless | 0.40 | 1.02 | 1.34 |
| Moving texture | 0.65 | 0.76 | 0.77 |
| Fine noise in RGB | 0.82 | 1.72 | 1.79 |
| Demo in grayscale | 1.12 | 21.68 | 34.00 |
| Demo with BT.601 matrix | 2.36 | 1.95 | 3.12 |
| Demo with full range | 15.77 | 2.62 | 4.90 |

The three color errors are rejected even with BT.709 labels. On the texture and the noise, respectively, the wrong matrix gave 1.97 and 2.03 in Y, the wrong range gave 6.43 and 2.60 in Y, and grayscale gave 4.89 and 5.98 in Cb. The calibration covers the engine's profile. A second encoding can fail even without editing: at CRF 16 the vertical demo reached 1.44 of the 1.55 allowed in Y, and with larger losses, at CRF 28, both formats failed (Y 2.18 and 2.36).

In the demo, these are rejected in both formats. The numbers are Y, horizontal and vertical: a damaged area of 96 pixels wide (53.09 and 28.92), a repeated moving frame (47.58 and 24.74), and a black line of 264×2 over the stamp for one second (9.52 and 6.25). In a single frame over the stamp, a horizontal 264×2 stroke gave 6.57 and 4.27, and a vertical one 2 pixels wide gave 3.37 and 4.43. The contrast between the black and the stamp's blue background is around 153 Y levels. On texture and noise, the horizontal line gave 7.71 and 6.94. On a dark background, white is tested, with about 198 levels of contrast. Black on the same dark background has about 21 levels of contrast and can pass.

A two-pixel stroke with 160 Y levels of contrast that crosses a whole cell changes its mean by 40 levels if both rows fall inside the cell. If it crosses the border between two cells, it contributes 20 to each. The RMS depends on the length inside the region. Changes of opposite sign inside a cell can cancel out. The relevant contrast is the one that survives encoding.

The difference also depends on the shape of the letter. In two unencoded signatures with the font the demo used then, Archivo SemiCondensed Bold, at (160, 200) on a horizontal canvas, changing 8 to 9 at 28 px gave 1.02 RMS in Y and stayed below the floor. Changing 1 to 8 gave 4.82. At 38 px, 2.50 and 9.44 were measured, respectively. The 38 px size is a simulation of a letter size, not validated on a vertical video.

## Audio

The AAC and the engine's own mix are decoded together at 48 kHz and subtracted sample by sample at the same instant. Two first-order filters with coefficients 0.04 and 0.4 split the error into three overlapping bands. The slow output, the difference between the two outputs, and the remainder with respect to the fast one are measured. The sum reconstructs the error. The filters keep their state across consecutive windows of 4,800 samples (100 ms).

The error level is expressed as absolute RMS relative to full scale. It is not divided by the energy of a nearly silent pause. A brief anomaly spread across windows, or a tone that falls at the crossover of two bands, can stay below the limit. The correlation is kept to recognize ambiguous positions in the phrases and to locate the sync marks.

The limit is 0.010 RMS in each band. The test tones have a peak amplitude of 0.025 (−32.04 dBFS), last 500 ms and are added before encoding. The check covers 120, 1,000, 3,000 and 10,000 Hz over a word and over a pause, including the 150 Hz base that keeps sounding between the demo's phrases. Digital silence and a synthetic harmonic voice with a pause of amplitude 0.00001 are also tested.

| Audio, FFmpeg 9.1 | Low | Mid | High |
|---|---:|---:|---:|
| Faithful demo | 0.001521 | 0.001839 | 0.002274 |
| AAC re-encode 192 kbit/s | 0.003016 | 0.003459 | 0.003844 |
| AAC re-encode 96 kbit/s | 0.003189 | 0.006406 | 0.005477 |
| Faithful harmonic voice | 0.000573 | 0.000223 | 0.000058 |
| 3 kHz tone over a word | 0.003016 | 0.013104 | 0.008568 |

In the harmonic voice, the smallest maximum among the eight tones gave 0.01261. A click of 16 samples with amplitude 0.45 gave 0.01880. Added noise of amplitude ±0.04 gave 0.01557, a 200 ms cut gave 0.09528, halving the level gave 0.06073 and inverting the audio gave 0.14225. These are results for those examples. An isolated one-sample click or a small drop in level can pass. Because the limit is absolute, a sound whose level in each band does not exceed 0.010 RMS (about −40 dBFS), for example very faint music in a pause, can be missing entirely without the verification noticing. The previous check, relative to the energy of each window, detected it in a pause.

Each take is measured from the start of its first audible word to the end of its last. Silent scenes are skipped. The per-take offset measurement allows one frame, with a maximum of 1600 samples. The limit is 1600 samples at 24, 25 and 30 fps, 960 at 50 fps and 800 at 60 fps. Each stretch of up to six seconds is compared if it has energy greater than zero. Only digital silence is excluded from the correlation, and it stays under the per-band check. In a seven-second phrase, the silent last second must not hide a shift of 3200 samples. Even an impulse of amplitude 2⁻²⁰ (energy 2⁻⁴⁰) makes it possible to detect that shift.

## Storage

Each frame uses 97,200 bytes uncompressed plus 4 bytes of length. It is stored with DEFLATE, and a length of zero reuses the previous reference. Writing and reading are sequential. During the comparison, up to seven image references are kept at 24, 25 and 30 fps, eleven at 50 fps and thirteen at 60 fps. The decoded frame and audio buffers of bounded duration are also kept. Each file's fingerprint is computed as a stream. The 32-bit mono WAV mix adds 192,000 bytes per second plus the header.

Linear estimates in decimal MB. Texture and noise correspond to ten frames generated by code. The size changes with motion and detail. The last column gives the raw volume of samples to store, without counting headers or the small possible expansion of DEFLATE.

| Duration and rate | Cards | Texture | Fine noise | Uncompressed |
|---|---:|---:|---:|---:|
| 4 min at 30 fps | 6.70 | 256.24 | 416.94 | 699.84 |
| 10 min at 30 fps | 16.75 | 640.59 | 1,042.34 | 1,749.60 |
| 10 min at 60 fps | 33.49 | 1,281.18 | 2,084.69 | 3,499.20 |
