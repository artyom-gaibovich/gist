#import <AppKit/AppKit.h>

bool gist_open_web_url(const char *validated) {
    @autoreleasepool {
        NSURL *url = [NSURL URLWithString:[NSString stringWithUTF8String:validated]];
        return url && [[NSWorkspace sharedWorkspace] openURL:url];
    }
}
