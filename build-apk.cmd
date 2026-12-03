@echo off
rem Builds dist\MyCommuteGameZone.apk from the web\ games.
rem Needs: JDK 21 at C:\Data\jdk-21, Android SDK (local.properties), Node for the rule tests.
setlocal
set "JAVA_HOME=C:\Data\jdk-21"
set "ROOT=%~dp0"

echo == Rule tests
call node "%ROOT%tools\test-lantern.js" || goto :fail
call node "%ROOT%tools\test-commuterun.js" || goto :fail

echo == Building release APK
pushd "%ROOT%android"
call "%ROOT%android\gradlew.bat" assembleRelease --console=plain -q || (popd & goto :fail)
popd

if not exist "%ROOT%dist" mkdir "%ROOT%dist"
copy /Y "%ROOT%android\app\build\outputs\apk\release\app-release.apk" "%ROOT%dist\MyCommuteGameZone.apk" >nul || goto :fail
echo == Done: %ROOT%dist\MyCommuteGameZone.apk
exit /b 0

:fail
echo == Build failed
exit /b 1
