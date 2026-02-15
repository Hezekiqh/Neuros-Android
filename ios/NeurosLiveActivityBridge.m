//
//  NeurosLiveActivityBridge.m
//  Neuros
//
//  Objective-C bridge for React Native
//

#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(NeurosLiveActivity, NSObject)

RCT_EXTERN_METHOD(startRoutineActivity:(NSString *)routineTitle
                  routineId:(NSString *)routineId
                  currentStepName:(NSString *)currentStepName
                  stepDuration:(int)stepDuration
                  totalSteps:(int)totalSteps
                  currentStepIndex:(int)currentStepIndex
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(updateActivity:(int)timeRemaining
                  stepTotalTime:(int)stepTotalTime
                  currentStepIndex:(int)currentStepIndex
                  totalSteps:(int)totalSteps
                  currentStepName:(NSString *)currentStepName
                  isRunning:(BOOL)isRunning
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(endActivity:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(areActivitiesEnabled:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(endAllActivities:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end
