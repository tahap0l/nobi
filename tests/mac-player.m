// A player for the trial of what macOS tells Nobi (scripts/mediaremote-test.mjs). It plays nothing and tells macOS
// that it does; what it is told it does as a real one would, so that one sees whether Nobi is heard.

#import <AppKit/AppKit.h>
#import <MediaPlayer/MediaPlayer.h>

static NSArray<NSString *> *songs;
static NSUInteger which = 0;
static BOOL plays = YES;
static double place = 12;
static NSDate *since;
static MPMediaItemArtwork *cover;

static void tell(void) {
  MPNowPlayingInfoCenter *center = MPNowPlayingInfoCenter.defaultCenter;
  center.playbackState = plays ? MPNowPlayingPlaybackStatePlaying : MPNowPlayingPlaybackStatePaused;
  center.nowPlayingInfo = @{
    MPMediaItemPropertyTitle : songs[which],
    MPMediaItemPropertyArtist : @"Nobi",
    MPMediaItemPropertyAlbumTitle : @"Lanterns",
    MPMediaItemPropertyPlaybackDuration : @240,
    MPMediaItemPropertyArtwork : cover,
    MPNowPlayingInfoPropertyElapsedPlaybackTime : @(place),
    MPNowPlayingInfoPropertyPlaybackRate : @(plays ? 1.0 : 0.0),
    MPNowPlayingInfoPropertyMediaType : @(MPNowPlayingInfoMediaTypeAudio),
  };
}

static void on(MPRemoteCommand *command, void (^act)(MPRemoteCommandEvent *)) {
  command.enabled = YES;
  [command addTargetWithHandler:^MPRemoteCommandHandlerStatus(MPRemoteCommandEvent *event) {
    if (plays) place -= since.timeIntervalSinceNow;
    since = [NSDate date];
    act(event);
    tell();
    printf("the player heard %s\n", NSStringFromClass([event class]).UTF8String);
    fflush(stdout);
    return MPRemoteCommandHandlerStatusSuccess;
  }];
}

int main(void) {
  @autoreleasepool {
    NSApplication *app = [NSApplication sharedApplication];
    [app setActivationPolicy:NSApplicationActivationPolicyAccessory];
    songs = @[ @"Night Watch", @"Paper Boats" ];
    since = [NSDate date];
    NSImage *picture = [NSImage imageWithSize:NSMakeSize(64, 64)
                                      flipped:NO
                               drawingHandler:^BOOL(NSRect rect) {
                                 [[NSColor orangeColor] setFill];
                                 NSRectFill(rect);
                                 return YES;
                               }];
    cover = [[MPMediaItemArtwork alloc] initWithBoundsSize:NSMakeSize(64, 64)
                                            requestHandler:^NSImage *(CGSize size) {
                                              return picture;
                                            }];
    MPRemoteCommandCenter *said = [MPRemoteCommandCenter sharedCommandCenter];
    on(said.playCommand, ^(MPRemoteCommandEvent *event) { plays = YES; });
    on(said.pauseCommand, ^(MPRemoteCommandEvent *event) { plays = NO; });
    on(said.togglePlayPauseCommand, ^(MPRemoteCommandEvent *event) { plays = !plays; });
    on(said.nextTrackCommand, ^(MPRemoteCommandEvent *event) { which = 1; place = 0; });
    on(said.previousTrackCommand, ^(MPRemoteCommandEvent *event) { which = 0; place = 0; });
    on(said.changePlaybackPositionCommand, ^(MPRemoteCommandEvent *event) {
      place = ((MPChangePlaybackPositionCommandEvent *)event).positionTime;
    });
    on(said.changeShuffleModeCommand, ^(MPRemoteCommandEvent *event) {});
    on(said.changeRepeatModeCommand, ^(MPRemoteCommandEvent *event) {});
    tell();
    // Whatever becomes of the trial, it doesn't stay.
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 300 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{ exit(0); });
    [app run];
  }
  return 0;
}
