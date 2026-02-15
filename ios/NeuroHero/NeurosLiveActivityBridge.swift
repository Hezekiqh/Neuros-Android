//
//  NeurosLiveActivityBridge.swift
//  Neuros
//
//  React Native bridge for controlling Live Activities
//

import Foundation
import ActivityKit

@objc(NeurosLiveActivity)
class NeurosLiveActivityBridge: NSObject {
    
    private var currentActivity: Activity<NeurosActivityAttributes>?
    
    @objc static func requiresMainQueueSetup() -> Bool {
        return true
    }
    
    // MARK: - Start Live Activity for Routine
    
    @objc(startRoutineActivity:routineId:currentStepName:totalSteps:currentStepIndex:resolver:rejecter:)
    func startRoutineActivity(_ routineTitle: String,
                              routineId: String,
                              currentStepName: String,
                              totalSteps: Int,
                              currentStepIndex: Int,
                              resolver resolve: @escaping RCTPromiseResolveBlock,
                              rejecter reject: @escaping RCTPromiseRejectBlock) {
        
        print("🎯 [LiveActivity] Starting routine activity: \(routineTitle)")
        
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            print("❌ [LiveActivity] Live Activities not enabled")
            reject("NOT_ENABLED", "Live Activities are not enabled on this device", nil)
            return
        }
        
        // End any existing activity first
        Task {
            for activity in Activity<NeurosActivityAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            
            await MainActor.run {
                let attributes = NeurosActivityAttributes(
                    routineTitle: routineTitle,
                    routineId: routineId
                )
                
                let initialState = NeurosActivityAttributes.ContentState(
                    stepElapsedSeconds: 0,
                    currentStepIndex: currentStepIndex,
                    totalSteps: totalSteps,
                    currentStepName: currentStepName,
                    isRunning: true
                )
                
                do {
                    let activity = try Activity.request(
                        attributes: attributes,
                        content: .init(state: initialState, staleDate: nil),
                        pushType: nil
                    )
                    
                    self.currentActivity = activity
                    print("✅ [LiveActivity] Started with ID: \(activity.id)")
                    
                    resolve([
                        "success": true,
                        "activityId": activity.id
                    ])
                } catch {
                    print("❌ [LiveActivity] Failed to start: \(error)")
                    reject("START_ERROR", "Failed to start Live Activity: \(error.localizedDescription)", error)
                }
            }
        }
    }
    
    // MARK: - Update Live Activity
    
    @objc(updateActivity:currentStepIndex:totalSteps:currentStepName:isRunning:resolver:rejecter:)
    func updateActivity(_ stepElapsedSeconds: Int,
                        currentStepIndex: Int,
                        totalSteps: Int,
                        currentStepName: String,
                        isRunning: Bool,
                        resolver resolve: @escaping RCTPromiseResolveBlock,
                        rejecter reject: @escaping RCTPromiseRejectBlock) {
        
        guard let activity = currentActivity else {
            reject("NO_ACTIVITY", "No active Live Activity to update", nil)
            return
        }
        
        let updatedState = NeurosActivityAttributes.ContentState(
            stepElapsedSeconds: stepElapsedSeconds,
            currentStepIndex: currentStepIndex,
            totalSteps: totalSteps,
            currentStepName: currentStepName,
            isRunning: isRunning
        )
        
        Task {
            await activity.update(
                ActivityContent(state: updatedState, staleDate: nil)
            )
            await MainActor.run {
                resolve(["success": true])
            }
        }
    }
    
    // MARK: - End Live Activity
    
    @objc(endActivity:rejecter:)
    func endActivity(_ resolve: @escaping RCTPromiseResolveBlock,
                     rejecter reject: @escaping RCTPromiseRejectBlock) {
        
        print("🛑 [LiveActivity] Ending activity")
        
        Task {
            if let activity = currentActivity {
                await activity.end(nil, dismissalPolicy: .default)
            }
            
            // Also end any other activities
            for activity in Activity<NeurosActivityAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            
            await MainActor.run {
                self.currentActivity = nil
                resolve(["success": true])
            }
        }
    }
    
    // MARK: - Check if Live Activities are supported
    
    @objc(areActivitiesEnabled:rejecter:)
    func areActivitiesEnabled(_ resolve: @escaping RCTPromiseResolveBlock,
                              rejecter reject: @escaping RCTPromiseRejectBlock) {
        let enabled = ActivityAuthorizationInfo().areActivitiesEnabled
        resolve(["enabled": enabled])
    }
    
    // MARK: - End all activities (cleanup)
    
    @objc(endAllActivities:rejecter:)
    func endAllActivities(_ resolve: @escaping RCTPromiseResolveBlock,
                          rejecter reject: @escaping RCTPromiseRejectBlock) {
        Task {
            for activity in Activity<NeurosActivityAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            await MainActor.run {
                self.currentActivity = nil
                resolve(["success": true])
            }
        }
    }
}

