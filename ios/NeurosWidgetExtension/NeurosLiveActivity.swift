//
//  NeurosLiveActivity.swift
//  NeurosWidgetExtension
//
//  Live Activity UI for Routine Progress
//

import ActivityKit
import WidgetKit
import SwiftUI

struct NeurosLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: NeurosActivityAttributes.self) { context in
            // Lock Screen / Banner UI
            LockScreenLiveActivityView(context: context)
        } dynamicIsland: { context in
            DynamicIsland {
                // Expanded Dynamic Island
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(context.attributes.routineTitle)
                            .font(.caption)
                            .fontWeight(.bold)
                            .foregroundColor(.cyan)
                            .lineLimit(1)
                        
                        Text("Step \(min(context.state.currentStepIndex + 1, context.state.totalSteps))/\(context.state.totalSteps)")
                            .font(.caption2)
                            .foregroundColor(.gray)
                    }
                }
                
                DynamicIslandExpandedRegion(.trailing) {
                    VStack(alignment: .trailing, spacing: 2) {
                        Text(formatTime(context.state.stepElapsedSeconds))
                            .font(.title2)
                            .fontWeight(.bold)
                            .foregroundColor(.white)
                            .monospacedDigit()
                        
                        Text("elapsed")
                            .font(.caption2)
                            .foregroundColor(.gray)
                    }
                }
                
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 6) {
                        Text(context.state.currentStepName)
                            .font(.subheadline)
                            .fontWeight(.semibold)
                            .foregroundColor(.white)
                            .lineLimit(1)
                        
                        // Progress dots
                        ProgressDotsView(
                            currentStep: context.state.currentStepIndex,
                            totalSteps: context.state.totalSteps
                        )
                    }
                }
                
                DynamicIslandExpandedRegion(.bottom) {
                    // Empty - removed progress bar
                    EmptyView()
                }
            } compactLeading: {
                // Compact leading - step indicator
                HStack(spacing: 3) {
                    Image(systemName: "flame.fill")
                        .foregroundColor(.orange)
                        .font(.caption2)
                    Text("\(min(context.state.currentStepIndex + 1, context.state.totalSteps))/\(context.state.totalSteps)")
                        .font(.caption2)
                        .fontWeight(.bold)
                        .foregroundColor(.white)
                }
            } compactTrailing: {
                // Compact trailing - elapsed time
                Text(formatTimeCompact(context.state.stepElapsedSeconds))
                    .font(.caption)
                    .fontWeight(.bold)
                    .foregroundColor(.cyan)
                    .monospacedDigit()
            } minimal: {
                // Minimal - circular progress
                ZStack {
                    Circle()
                        .stroke(Color.gray.opacity(0.3), lineWidth: 2)
                    Circle()
                        .trim(from: 0, to: CGFloat(min(context.state.currentStepIndex + 1, context.state.totalSteps)) / CGFloat(max(context.state.totalSteps, 1)))
                        .stroke(Color.cyan, lineWidth: 2)
                        .rotationEffect(.degrees(-90))
                    Text("\(min(context.state.currentStepIndex + 1, context.state.totalSteps))")
                        .font(.caption2)
                        .fontWeight(.bold)
                        .foregroundColor(.white)
                }
            }
        }
    }
    
    private func formatTime(_ seconds: Int) -> String {
        let mins = seconds / 60
        let secs = seconds % 60
        return String(format: "%d:%02d", mins, secs)
    }
    
    private func formatTimeCompact(_ seconds: Int) -> String {
        let mins = seconds / 60
        let secs = seconds % 60
        if mins > 0 {
            return String(format: "%d:%02d", mins, secs)
        } else {
            return "\(secs)s"
        }
    }
}

// MARK: - Progress Dots View
struct ProgressDotsView: View {
    let currentStep: Int
    let totalSteps: Int
    
    var body: some View {
        HStack(spacing: 6) {
            if totalSteps <= 7 {
                // Show individual dots with numbers
                ForEach(0..<totalSteps, id: \.self) { index in
                    StepDot(
                        stepNumber: index + 1,
                        isCompleted: index < currentStep,
                        isCurrent: index == currentStep,
                        showNumber: totalSteps <= 5
                    )
                }
            } else {
                // Too many steps - show condensed view
                ForEach(0..<3, id: \.self) { index in
                    StepDot(
                        stepNumber: index + 1,
                        isCompleted: index < currentStep,
                        isCurrent: index == currentStep,
                        showNumber: false
                    )
                }
                
                Text("...")
                    .font(.caption2)
                    .foregroundColor(.gray)
                
                Text("\(currentStep + 1)/\(totalSteps)")
                    .font(.caption2)
                    .fontWeight(.bold)
                    .foregroundColor(.cyan)
            }
        }
    }
}

struct StepDot: View {
    let stepNumber: Int
    let isCompleted: Bool
    let isCurrent: Bool
    let showNumber: Bool
    
    var body: some View {
        ZStack {
            Circle()
                .fill(dotColor)
                .frame(width: dotSize, height: dotSize)
            
            if isCurrent {
                Circle()
                    .stroke(Color.cyan, lineWidth: 2)
                    .frame(width: dotSize + 4, height: dotSize + 4)
            }
            
            if showNumber {
                Text("\(stepNumber)")
                    .font(.system(size: 8, weight: .bold))
                    .foregroundColor(isCompleted || isCurrent ? .black : .gray)
            }
        }
    }
    
    private var dotColor: Color {
        if isCompleted {
            return .green
        } else if isCurrent {
            return .cyan
        } else {
            return Color.gray.opacity(0.4)
        }
    }
    
    private var dotSize: CGFloat {
        showNumber ? 16 : 10
    }
}

// MARK: - Lock Screen View
struct LockScreenLiveActivityView: View {
    let context: ActivityViewContext<NeurosActivityAttributes>
    
    var body: some View {
        VStack(spacing: 12) {
            // Top row: Routine title and elapsed time
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(context.attributes.routineTitle)
                        .font(.headline)
                        .fontWeight(.bold)
                        .foregroundColor(.cyan)
                    
                    Text("Step \(min(context.state.currentStepIndex + 1, context.state.totalSteps)) of \(context.state.totalSteps)")
                        .font(.caption)
                        .foregroundColor(.gray)
                }
                
                Spacer()
                
                VStack(alignment: .trailing, spacing: 2) {
                    Text(formatTime(context.state.stepElapsedSeconds))
                        .font(.title)
                        .fontWeight(.bold)
                        .foregroundColor(.white)
                        .monospacedDigit()
                    
                    if !context.state.isRunning {
                        Text("PAUSED")
                            .font(.caption2)
                            .fontWeight(.bold)
                            .foregroundColor(.orange)
                    }
                }
            }
            
            // Current step name
            Text(context.state.currentStepName)
                .font(.title3)
                .fontWeight(.semibold)
                .foregroundColor(.white)
                .frame(maxWidth: .infinity, alignment: .leading)
            
            // Progress dots
            HStack(spacing: 8) {
                ForEach(0..<min(context.state.totalSteps, 10), id: \.self) { index in
                    LockScreenStepDot(
                        stepNumber: index + 1,
                        isCompleted: index < context.state.currentStepIndex,
                        isCurrent: index == context.state.currentStepIndex,
                        totalSteps: context.state.totalSteps
                    )
                }
                
                if context.state.totalSteps > 10 {
                    Text("+\(context.state.totalSteps - 10)")
                        .font(.caption2)
                        .foregroundColor(.gray)
                }
            }
        }
        .padding(16)
        .background(Color.black)
    }
    
    private func formatTime(_ seconds: Int) -> String {
        let mins = seconds / 60
        let secs = seconds % 60
        return String(format: "%d:%02d", mins, secs)
    }
}

struct LockScreenStepDot: View {
    let stepNumber: Int
    let isCompleted: Bool
    let isCurrent: Bool
    let totalSteps: Int
    
    var body: some View {
        ZStack {
            Circle()
                .fill(dotColor)
                .frame(width: dotSize, height: dotSize)
            
            if isCurrent {
                Circle()
                    .stroke(Color.cyan, lineWidth: 2)
                    .frame(width: dotSize + 4, height: dotSize + 4)
            }
            
            if totalSteps <= 6 {
                Text("\(stepNumber)")
                    .font(.system(size: 10, weight: .bold))
                    .foregroundColor(isCompleted || isCurrent ? .black : .white)
            }
        }
    }
    
    private var dotColor: Color {
        if isCompleted {
            return .green
        } else if isCurrent {
            return .cyan
        } else {
            return Color.gray.opacity(0.4)
        }
    }
    
    private var dotSize: CGFloat {
        totalSteps <= 6 ? 20 : 12
    }
}

// MARK: - Preview
#Preview("Live Activity", as: .content, using: NeurosActivityAttributes(
    routineTitle: "Morning Routine",
    routineId: "routine-123"
)) {
    NeurosLiveActivity()
} contentStates: {
    NeurosActivityAttributes.ContentState(
        stepElapsedSeconds: 45,
        currentStepIndex: 2,
        totalSteps: 5,
        currentStepName: "Meditate for 1 minute",
        isRunning: true
    )
}
