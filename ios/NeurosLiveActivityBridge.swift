//
//  NeurosLiveActivityBridge.swift
//  Neuros
//
//  React Native bridge for controlling Live Activities
//

import Foundation
import ActivityKit

@objc(NeurosLiveActivityBridge)
class NeurosLiveActivityBridge: NSObject {
    
    private var currentActivity: Activity<NeurosActivityAttributes>?
    
    @objc static func requiresMainQueueSetup() -> Bool {
        return true
    }
    
    // MARK: - Start Live Activity
    
    @objc
    func startLiveActivity(_ sessionName: String,
                          duration: Int,
                          resolver resolve: @escaping RCTPromiseResolveBlock,
                          rejecter reject: @escaping RCTPromiseRejectBlock) {
        
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            reject("NOT_ENABLED", "Live Activities are not enabled on this device", nil)
            return
        }
        
        let attributes = NeurosActivityAttributes(
            sessionName: sessionName,
            totalDuration: duration,
            startTime: Date()
        )
        
        let initialState = NeurosActivityAttributes.ContentState(
            timeRemaining: duration,
            isBlocking: false,
            progress: 0.0,
            status: "focusing"
        )
        
        do {
            let activity = try Activity.request(
                attributes: attributes,
                content: .init(state: initialState, staleDate: nil),
                pushType: nil
            )
            
            currentActivity = activity
            
            resolve([
                "success": true,
                "activityId": activity.id
            ])
        } catch {
            reject("START_ERROR", "Failed to start Live Activity: \(error.localizedDescription)", error)
        }
    }
    
    // MARK: - Update Live Activity
    
    @objc
    func updateLiveActivity(_ timeRemaining: Int,
                           progress: Double,
                           isBlocking: Bool,
                           status: String,
                           resolver resolve: @escaping RCTPromiseResolveBlock,
                           rejecter reject: @escaping RCTPromiseRejectBlock) {
        
        guard let activity = currentActivity else {
            reject("NO_ACTIVITY", "No active Live Activity to update", nil)
            return
        }
        
        let updatedState = NeurosActivityAttributes.ContentState(
            timeRemaining: timeRemaining,
            isBlocking: isBlocking,
            progress: progress,
            status: status
        )
        
        Task {
            await activity.update(
                ActivityContent(state: updatedState, staleDate: nil)
            )
            
            DispatchQueue.main.async {
                resolve(["success": true])
            }
        }
    }
    
    // MARK: - End Live Activity
    
    @objc
    func endLiveActivity(_ finalStatus: String,
                        resolver resolve: @escaping RCTPromiseResolveBlock,
                        rejecter reject: @escaping RCTPromiseRejectBlock) {
        
        guard let activity = currentActivity else {
            reject("NO_ACTIVITY", "No active Live Activity to end", nil)
            return
        }
        
        let finalState = NeurosActivityAttributes.ContentState(
            timeRemaining: 0,
            isBlocking: false,
            progress: 1.0,
            status: finalStatus
        )
        
        Task {
            await activity.end(
                ActivityContent(state: finalState, staleDate: nil),
                dismissalPolicy: .default
            )
            
            DispatchQueue.main.async {
                self.currentActivity = nil
                resolve(["success": true])
            }
        }
    }
    
    // MARK: - Check if Live Activities are supported
    
    @objc
    func areActivitiesEnabled(_ resolve: @escaping RCTPromiseResolveBlock,
                             rejecter reject: @escaping RCTPromiseRejectBlock) {
        let enabled = ActivityAuthorizationInfo().areActivitiesEnabled
        resolve(["enabled": enabled])
    }
    
    // MARK: - End all activities (cleanup)
    
    @objc
    func endAllActivities(_ resolve: @escaping RCTPromiseResolveBlock,
                         rejecter reject: @escaping RCTPromiseRejectBlock) {
        Task {
            for activity in Activity<NeurosActivityAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            
            DispatchQueue.main.async {
                self.currentActivity = nil
                resolve(["success": true])
            }
        }
    }
}
