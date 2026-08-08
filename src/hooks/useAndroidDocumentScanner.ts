// // src/hooks/useAndroidDocumentScanner.ts
// import { useFrameOutput, type Frame } from 'react-native-vision-camera';
// import { useRunOnJS } from 'react-native-worklets-core';

// export type DetectedRect = {
//   x: number;
//   y: number;
//   width: number;
//   height: number;
// } | null;

// export type DetectionPayload = {
//   rect: DetectedRect;
//   confidence: number;
// };

// type UseAndroidDocumentScannerOptions = {
//   onDetection: (payload: DetectionPayload) => void;
// };

// export function useAndroidDocumentScanner({
//   onDetection,
// }: UseAndroidDocumentScannerOptions) {
//   const emitDetection = useRunOnJS(
//     (payload: DetectionPayload) => {
//       onDetection(payload);
//     },
//     [onDetection]
//   );

//   const frameOutput = useFrameOutput({
//     pixelFormat: 'yuv',
//     onFrame(frame: Frame) {
//       'worklet';

//       try {
//         // Placeholder detector:
//         // this keeps the app compiling after removing the broken resize plugin.
//         // Replace this with your real contour / ML logic next.
//         emitDetection({
//           rect: null,
//           confidence: 0,
//         });
//       } finally {
//         frame.dispose();
//       }
//     },
//   });

//   return { frameOutput };
// }