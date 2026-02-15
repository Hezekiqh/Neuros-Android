//
//  NeurosActivityAttributes.swift
//  NeurosWidgetExtension
//
//  Shared ActivityAttributes for Live Activity
//

import ActivityKit
import Foundation

struct NeurosActivityAttributes: ActivityAttributes {
    // ContentState contains dynamic data that can be updated
    public struct ContentState: Codable, Hashable {
        var stepElapsedSeconds: Int     // Seconds elapsed in current step
        var currentStepIndex: Int       // 0-based index of current step
        var totalSteps: Int             // Total number of steps
        var currentStepName: String     // Name of current step
        var isRunning: Bool             // Whether timer is running (not paused)
    }
    
    // Static attributes set when activity starts (cannot change)
    var routineTitle: String            // e.g., "Morning Routine"
    var routineId: String               // Unique ID for the routine
}
