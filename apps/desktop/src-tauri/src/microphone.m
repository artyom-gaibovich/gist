#import <AVFoundation/AVFoundation.h>

// Called serially from a blocking worker, never from the main run loop.
static AVAudioRecorder *recorder;

int reel_start(const char *path) {
    @autoreleasepool {
        if (recorder) return 2;
        AVAuthorizationStatus status = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeAudio];
        if (status == AVAuthorizationStatusNotDetermined) {
            dispatch_semaphore_t done = dispatch_semaphore_create(0);
            [AVCaptureDevice requestAccessForMediaType:AVMediaTypeAudio completionHandler:^(BOOL granted) {
                (void)granted;
                dispatch_semaphore_signal(done);
            }];
            dispatch_semaphore_wait(done, DISPATCH_TIME_FOREVER);
            status = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeAudio];
        }
        if (status != AVAuthorizationStatusAuthorized) return 1;
        NSURL *url = [NSURL fileURLWithPath:[NSString stringWithUTF8String:path]];
        NSDictionary *settings = @{AVFormatIDKey: @(kAudioFormatMPEG4AAC),
            AVSampleRateKey: @44100, AVNumberOfChannelsKey: @1, AVEncoderBitRateKey: @96000};
        AVAudioRecorder *input = [[AVAudioRecorder alloc] initWithURL:url settings:settings error:NULL];
        if (![input record]) return 2;
        recorder = input;
        return 0;
    }
}

int reel_stop(void) {
    @autoreleasepool {
        BOOL active = recorder.isRecording;
        [recorder stop];
        recorder = nil;
        return active;
    }
}
