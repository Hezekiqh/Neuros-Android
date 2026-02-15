//
//  NeurosWidgetBundle.swift
//  NeurosWidgetExtension
//
//  Created for Neuros Live Activity Support
//

import WidgetKit
import SwiftUI

@main
struct NeurosWidgetBundle: WidgetBundle {
    var body: some Widget {
        // Live Activity for Focus Mode
        NeurosLiveActivity()
    }
}
